import * as THREE from 'three';
import type { CameraItem, CameraPath } from './anim-types';
import type { CameraPose } from './camera';
import { eased, glide } from './ease';
import { makePathCurve, upFor, type PathCurve } from './path-curve';

export { makePathCurve, pathSeconds, type PathCurve } from './path-curve';

export interface TrackView { name: string; projection: string; fov: number; scene: { position: number[]; target: number[]; up: number[] } }

/** A part, or a group of them, begins to arrive at `at` seconds and ends at `point`; earliest first. */
export interface Arrival { at: number; point: number[] }

export interface TrackSources { paths: CameraPath[]; views: TrackView[]; arrivals?: Arrival[] }

export interface TrackLook {
  /** Where the camera was when the animation began: the free camera, and the side an orbit starts from. */
  pose: CameraPose;
  box: THREE.Box3;
  aspect: number;
}

export interface CameraTrack {
  /** The camera at a moment of the animation; null while it is free, so the person may move it. */
  at(seconds: number): CameraPose | null;
  /** The move that has the camera at a moment. */
  item(seconds: number): CameraItem | null;
}

interface Frame { target: THREE.Vector3; heading: number; pitch: number; reach: number; roll: number; fov: number; flat: boolean }

const FIT = 1.08;
const NEAR_LEAST = 140;
const NEAR_MOST = 200;
const LIFT = 8;
const FOLLOW_SECONDS = 1.1;
const FLAT_FOV = 10;
const CARRY = 0.35;
const TICK = 1 / 240;
const TOUCHING = 0.02;
const STEEP = THREE.MathUtils.degToRad(89.9);
const TAU = Math.PI * 2;

const wrap = (a: number): number => a - TAU * Math.round(a / TAU);
const halfTan = (fov: number): number => Math.tan(THREE.MathUtils.degToRad(fov) / 2);
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

const look = new THREE.Vector3();
const up = new THREE.Vector3();
const plumb = new THREE.Vector3();
const side = new THREE.Vector3();

function toFrame(p: CameraPose): Frame {
  const target = new THREE.Vector3().fromArray(p.target);
  look.fromArray(p.position).sub(target).negate();
  const reach = Math.max(1e-3, look.length());
  look.divideScalar(reach);
  up.fromArray(p.up).normalize();
  const flat = Math.hypot(look.x, look.z);
  const heading = flat > 1e-3 ? Math.atan2(look.x, look.z) : Math.atan2(-Math.sign(look.y) * up.x, -Math.sign(look.y) * up.z);
  upFor(look, heading, plumb);
  const roll = Math.atan2(side.crossVectors(plumb, up).dot(look), plumb.dot(up));
  return { target, heading, pitch: Math.asin(THREE.MathUtils.clamp(look.y, -1, 1)), reach, roll: Math.abs(roll) < 1e-6 ? 0 : roll, fov: p.fov, flat: p.orthographic };
}

function toPose(f: Frame): CameraPose {
  const level = Math.cos(f.pitch);
  look.set(level * Math.sin(f.heading), Math.sin(f.pitch), level * Math.cos(f.heading));
  upFor(look, f.heading, up);
  if (f.roll) up.applyAxisAngle(look, f.roll);
  return { position: f.target.clone().addScaledVector(look, -f.reach).toArray(), target: f.target.toArray(), up: up.toArray(), fov: f.fov, orthographic: f.flat };
}

/** The same picture at the target drawn with a very long lens, so a flat view and a deep one can glide into each other. */
function long(f: Frame): Frame {
  return { ...f, reach: (f.reach * halfTan(f.fov)) / halfTan(FLAT_FOV), fov: FLAT_FOV, flat: false };
}

function blend(a: Frame, b: Frame, k: number, turn: number): Frame {
  if (k <= 0) return a;
  if (k >= 1) return b;
  if (a.flat !== b.flat) return blend(a.flat ? long(a) : a, b.flat ? long(b) : b, k, turn);
  const raw = b.heading - a.heading;
  const away = turn + wrap(raw - turn);
  const size = Math.exp(mix(Math.log(a.reach * halfTan(a.fov)), Math.log(b.reach * halfTan(b.fov)), k));
  const fov = mix(a.fov, b.fov, k);
  return {
    target: new THREE.Vector3().lerpVectors(a.target, b.target, k),
    heading: a.heading + away * k,
    pitch: mix(a.pitch, b.pitch, k),
    reach: size / halfTan(fov),
    roll: a.roll + wrap(b.roll - a.roll) * k,
    fov,
    flat: a.flat,
  };
}

function follower(arrivals: Arrival[], rest: THREE.Vector3): (t: number) => THREE.Vector3 {
  const half = FOLLOW_SECONDS / 2;
  const count = arrivals.length;
  const share = (t: number, at: number): number => glide((t - at + half) / FOLLOW_SECONDS);
  return (t) => {
    if (!count) return rest.clone();
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((arrivals[mid]?.at ?? 0) <= t + half) lo = mid + 1;
      else hi = mid;
    }
    const out = new THREE.Vector3();
    let left = 1;
    for (let i = lo - 1; i > 0 && left > 1e-6; i--) {
      const a = arrivals[i] as Arrival;
      const k = share(t, a.at);
      out.x += (a.point[0] ?? 0) * left * k;
      out.y += (a.point[1] ?? 0) * left * k;
      out.z += (a.point[2] ?? 0) * left * k;
      left *= 1 - k;
    }
    const first = arrivals[0]?.point ?? [0, 0, 0];
    return out.set(out.x + (first[0] ?? 0) * left, out.y + (first[1] ?? 0) * left + LIFT, out.z + (first[2] ?? 0) * left);
  };
}

/** The camera of an animation as a pure function of time, in scene axes. Each move glides out of the one before it over
 *  its `blend` seconds; the last move keeps the camera where it ended. */
export function makeTrack(moves: CameraItem[], sources: TrackSources, view: TrackLook): CameraTrack {
  const items = moves.map((m, i) => ({ m, i })).sort((a, b) => a.m.start - b.m.start || a.i - b.i).map((e) => e.m);
  const rest = toFrame(view.pose);
  const box = view.box;
  const middle = box.isEmpty() ? rest.target.clone() : box.getCenter(new THREE.Vector3());
  const radius = box.isEmpty() ? 80 : Math.max(20, box.getSize(new THREE.Vector3()).length() / 2);
  const across = box.isEmpty() ? 80 : Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 80) / 2;
  const newest = follower(sources.arrivals ?? [], middle);
  const curves = new Map<string, PathCurve>();
  const own: Array<((t: number) => Frame) | null> = [];
  const turns: number[] = [];

  const share = (m: CameraItem, t: number): number => eased(m.ease, m.length > 0 ? (t - m.start) / m.length : 1);
  const before = (i: number): Frame => frame(i - 1, items[i]?.start ?? 0);

  const maker = (m: CameraItem, i: number): ((t: number) => Frame) | null => {
    const s = m.source;
    if (s.kind === 'path') {
      const path = sources.paths.find((p) => p.id === s.path);
      const keys = path?.scene?.keys ?? [];
      if (!path || keys.length < 2) return null;
      const curve = curves.get(path.id) ?? makePathCurve(path, keys);
      curves.set(path.id, curve);
      return (t) => {
        const k = share(m, t);
        return toFrame(curve.at((s.reverse ? 1 - k : k) * curve.seconds));
      };
    }
    if (s.kind === 'view') {
      const saved = sources.views.find((v) => v.name === s.view);
      if (!saved) return null;
      const still = toFrame({ ...saved.scene, fov: saved.fov, orthographic: saved.projection === 'orthographic' });
      return () => still;
    }
    if (s.kind === 'orbit') {
      const from = before(i).heading;
      const tan = halfTan(rest.fov);
      const reach = ((radius * FIT) / Math.sin(Math.atan(tan * Math.min(1, view.aspect || 1)))) * s.distance;
      const pitch = -THREE.MathUtils.clamp(THREE.MathUtils.degToRad(s.height), -STEEP, STEEP);
      return (t) => ({ target: middle, heading: from + TAU * s.turns * share(m, t), pitch, reach, roll: 0, fov: rest.fov, flat: rest.flat });
    }
    if (s.kind === 'follow') {
      const from = before(i);
      const reach = Math.max(NEAR_LEAST, Math.min(across, NEAR_MOST)) * s.distance;
      return (t) => ({ target: newest(t), heading: from.heading, pitch: THREE.MathUtils.clamp(from.pitch, -STEEP, STEEP), reach, roll: 0, fov: rest.fov, flat: rest.flat });
    }
    return null;
  };

  const alone = (i: number, t: number): Frame => {
    const m = items[i];
    if (!m) return rest;
    if (own[i] === undefined) own[i] = maker(m, i);
    const f = own[i];
    return f ? f(m.source.kind === 'follow' ? t : Math.min(t, m.start + m.length)) : rest;
  };

  /** The move before, kept rolling for a moment past its end so that the glide out of it does not begin with a jolt. */
  const carried = (i: number, t: number, over: number): Frame => {
    const m = items[i - 1];
    const at = frame(i - 1, t);
    if (!m || m.source.kind === 'free' || m.source.kind === 'follow' || !over) return at;
    const end = m.start + m.length;
    const start = items[i]?.start ?? 0;
    if (t <= end || start - end > TOUCHING) return at;
    const a = frame(i - 1, end - TICK);
    const tau = over * CARRY;
    const k = (tau * (1 - Math.exp(-(t - end) / tau))) / TICK;
    return {
      target: at.target.clone().addScaledVector(look.subVectors(at.target, a.target), k),
      heading: at.heading + wrap(at.heading - a.heading) * k,
      pitch: THREE.MathUtils.clamp(at.pitch + (at.pitch - a.pitch) * k, -STEEP, STEEP),
      reach: at.reach * Math.exp(THREE.MathUtils.clamp(Math.log(at.reach / a.reach) * k, -0.7, 0.7)),
      roll: at.roll + wrap(at.roll - a.roll) * k,
      fov: THREE.MathUtils.clamp(at.fov + (at.fov - a.fov) * k, FLAT_FOV, 100),
      flat: at.flat,
    };
  };

  const overOf = (m: CameraItem): number => Math.min(m.blend, m.length);

  const frame = (i: number, t: number): Frame => {
    const m = items[i];
    if (!m) return rest;
    const over = overOf(m);
    if (t >= m.start + over) return alone(i, t);
    const now = alone(i, Math.max(t, m.start));
    if (over <= 0) return now;
    const half = m.start + over / 2;
    turns[i] ??= wrap(alone(i, half).heading - carried(i, half, over).heading);
    return blend(carried(i, t, over), now, glide((t - m.start) / over), turns[i] ?? 0);
  };

  const which = (t: number): number => {
    let i = -1;
    while (i + 1 < items.length && (items[i + 1]?.start ?? 0) <= t) i++;
    return i;
  };

  return {
    at(t) {
      const i = which(t);
      const m = items[i];
      if (!m) return null;
      if (t >= m.start + overOf(m)) {
        if (own[i] === undefined) own[i] = maker(m, i);
        if (!own[i]) return null;
      }
      return toPose(frame(i, t));
    },
    item: (t) => items[which(t)] ?? null,
  };
}
