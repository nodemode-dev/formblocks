import * as THREE from 'three';
import type { Tint } from './batch';
import type { CameraPose } from './camera';
import type { PlayPart, PlayState } from './model-scene';

export const PLAY_KINDS = ['rain', 'steps', 'exploded', 'macro', 'flipbook', 'layers', 'spiral', 'grow', 'scatter', 'wire', 'orbit', 'colours', 'rewind', 'slide', 'pop'] as const;
export type PlayKind = typeof PLAY_KINDS[number];

export interface PlayLook {
  background: THREE.Color;
  accent: THREE.Color;
  pose: CameraPose;
  box: THREE.Box3;
}

export interface PlayPlan {
  kind: PlayKind;
  duration: number;
  count: number;
  at(t: number): Map<string, PlayState | null>;
  camera(t: number): CameraPose | null;
  label(t: number): string;
}

const HOLD = 0.8;
const UP = new THREE.Vector3(0, 1, 0);
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const outCubic = (x: number): number => 1 - (1 - x) ** 3;
const inCubic = (x: number): number => x ** 3;
const inOutCubic = (x: number): number => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const outBack = (x: number): number => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;
function outBounce(x: number): number {
  const n = 7.5625;
  const d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75;
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375;
  return n * (x -= 2.625 / d) * x + 0.984375;
}

interface Slot { part: PlayPart; start: number; length: number; at: THREE.Vector3; matrix: THREE.Matrix4; state: PlayState; group: number }

const tmp = new THREE.Matrix4();
const tmp2 = new THREE.Matrix4();
const v = new THREE.Vector3();

function spread(count: number, length: number): number {
  const total = THREE.MathUtils.clamp(2 + count * 0.25, 4, 40);
  return count > 1 ? Math.max(0.02, (total - length) / (count - 1)) : 0;
}

function fadeTint(bg: THREE.Color, a: number): Tint {
  return [bg.r, bg.g, bg.b, clamp01(a)];
}

function moved(s: Slot, dx: number, dy: number, dz: number): PlayState {
  s.matrix.makeTranslation(dx, dy, dz).multiply(s.part.world);
  return s.state;
}

function scaled(s: Slot, k: number): PlayState {
  const p = s.at;
  const f = Math.max(k, 0.001);
  s.matrix.makeTranslation(p.x, p.y, p.z).multiply(tmp.makeScale(f, f, f)).multiply(tmp2.makeTranslation(-p.x, -p.y, -p.z)).multiply(s.part.world);
  return s.state;
}

function turnedAbout(s: Slot, centre: THREE.Vector3, angle: number, dx: number, dy: number, dz: number): PlayState {
  s.matrix.makeTranslation(centre.x + dx, centre.y + dy, centre.z + dz).multiply(tmp.makeRotationY(angle)).multiply(tmp2.makeTranslation(-centre.x, -centre.y, -centre.z)).multiply(s.part.world);
  return s.state;
}

function rotatedPose(base: CameraPose, angle: number): CameraPose {
  const target = new THREE.Vector3().fromArray(base.target);
  const pos = new THREE.Vector3().fromArray(base.position).sub(target).applyAxisAngle(UP, angle).add(target);
  const up = new THREE.Vector3().fromArray(base.up).applyAxisAngle(UP, angle);
  return { ...base, position: pos.toArray(), up: up.toArray() };
}

function lerpPose(a: CameraPose, b: CameraPose, k: number): CameraPose {
  const mix = (x: number[], y: number[]): number[] => x.map((n, i) => n + ((y[i] ?? n) - n) * k);
  return { ...a, position: mix(a.position, b.position), target: mix(a.target, b.target), up: mix(a.up, b.up) };
}

export function makePlan(kind: PlayKind, parts: PlayPart[], look: PlayLook): PlayPlan {
  const ordered = [...parts].sort((a, b) => a.step - b.step || a.order - b.order);
  const box = look.box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-80, -80, -80), new THREE.Vector3(80, 0, 80)) : look.box;
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(size.x, size.z, 80) / 2;
  const height = Math.max(size.y, 24);
  const bg = look.background;
  const accent = look.accent;
  const states = new Map<string, PlayState | null>();
  const slot = (part: PlayPart): Slot => {
    const matrix = new THREE.Matrix4();
    return { part, start: 0, length: 1, at: new THREE.Vector3().setFromMatrixPosition(part.world), matrix, state: { matrix }, group: 0 };
  };
  let slots = ordered.map(slot);
  const n = slots.length;
  let label = (t: number): string => {
    const done = slots.filter((s) => t >= s.start).length;
    return `${Math.min(done, n)} / ${n}`;
  };
  let camera: (t: number) => CameraPose | null = () => null;
  let start = 0;

  const byOrder = (len: number, gapScale = 1): void => {
    const gap = spread(n, len) * gapScale;
    slots.forEach((s, i) => { s.start = i * gap; s.length = len; });
  };
  const byGroups = (key: (s: Slot) => number, len: number, pause: number, inner: number): number => {
    const groups = [...new Set(slots.map(key))].sort((a, b) => a - b);
    let t = 0;
    for (const g of groups) {
      const members = slots.filter((s) => key(s) === g);
      members.forEach((s, i) => { s.start = t + i * inner; s.length = len; s.group = g; });
      t += len + (members.length - 1) * inner + pause;
    }
    return groups.length;
  };

  let frame: (s: Slot, p: number, t: number) => PlayState | null;
  const drop = Math.max(height * 1.5, 160) + 120;

  switch (kind) {
    case 'rain':
    case 'orbit':
      byOrder(1.1);
      frame = (s, p) => (p <= 0 ? null : moved(s, 0, drop * (1 - outBounce(p)), 0));
      if (kind === 'orbit') camera = (t) => rotatedPose(look.pose, (2 * Math.PI * t) / plan.duration);
      break;
    case 'steps': {
      byGroups((s) => s.part.step, 0.7, 0.35, 0.04);
      frame = (s, p) => {
        if (p <= 0) return null;
        const e = outCubic(p);
        const st = moved(s, 0, 80 * (1 - e), 0);
        st.face = fadeTint(bg, 1 - e);
        return st;
      };
      label = (t) => {
        const shown = slots.filter((s) => t >= s.start).map((s) => s.part.step);
        return shown.length ? `Step ${Math.max(...shown)}` : '';
      };
      break;
    }
    case 'exploded': {
      byOrder(1.4, 0.6);
      const out = slots.map((s) => v.copy(s.at).sub(centre).multiplyScalar(1.6).addScaledVector(UP, radius * 0.4).clone());
      frame = (s, p) => {
        const k = 1 - inOutCubic(clamp01(p));
        const o = out[slots.indexOf(s)] ?? v.set(0, 0, 0);
        return moved(s, o.x * k, o.y * k, o.z * k);
      };
      start = -0.6;
      break;
    }
    case 'macro': {
      slots.forEach((s, i) => { s.start = 0.6 + i * 1.05; s.length = 0.9; });
      frame = (s, p) => (p <= 0 ? null : moved(s, 0, 70 * (1 - outCubic(p)), 0));
      const base = look.pose;
      const from = new THREE.Vector3().fromArray(base.position).sub(new THREE.Vector3().fromArray(base.target)).normalize();
      const close = Math.max(140, Math.min(radius, 200));
      const near = (i: number): CameraPose => {
        const at = (slots[Math.max(0, Math.min(n - 1, i))]?.at ?? centre).clone().addScaledVector(UP, 8);
        return { ...base, target: at.toArray(), position: at.clone().addScaledVector(from, close).toArray() };
      };
      camera = (t) => {
        const last = n ? (slots[n - 1]?.start ?? 0) + 0.9 : 0;
        if (t >= last) return lerpPose(near(n - 1), base, inOutCubic(clamp01((t - last) / 1.2)));
        if (t < 0.6) return lerpPose(base, near(0), inOutCubic(t / 0.6));
        const i = Math.floor((t - 0.6) / 1.05);
        const k = inOutCubic(clamp01(((t - 0.6) % 1.05) / 0.4));
        return i === 0 ? near(0) : lerpPose(near(i - 1), near(i), k);
      };
      break;
    }
    case 'flipbook': {
      const steps = [...new Set(slots.map((s) => s.part.step))].sort((a, b) => a - b);
      const page = 0.9;
      slots.forEach((s) => { s.group = steps.indexOf(s.part.step); s.start = s.group * page; s.length = page; });
      frame = (s, p, t) => {
        if (p <= 0) return null;
        const current = Math.min(steps.length - 1, Math.floor(t / page));
        const st = moved(s, 0, 0, 0);
        const flash = clamp01(1 - (t - s.start) / 0.3);
        st.face = s.group < current && t < steps.length * page ? fadeTint(bg, 0.55) : undefined;
        st.line = flash > 0 ? [accent.r, accent.g, accent.b, flash] : undefined;
        return st;
      };
      label = (t) => (steps.length ? `Step ${steps[Math.min(steps.length - 1, Math.floor(t / page))]}` : '');
      break;
    }
    case 'layers': {
      byGroups((s) => Math.round(s.at.y / 8), 0.6, 0.05, 0.01);
      frame = (s, p) => {
        if (p <= 0) return null;
        const e = outCubic(p);
        const st = moved(s, 0, -40 * (1 - e), 0);
        st.face = fadeTint(bg, 1 - e);
        return st;
      };
      break;
    }
    case 'spiral': {
      byOrder(1.6);
      frame = (s, p) => {
        if (p <= 0) return null;
        const e = outCubic(p);
        const dx = s.at.x - centre.x;
        const dz = s.at.z - centre.z;
        const r = Math.hypot(dx, dz);
        const a0 = Math.atan2(dz, dx);
        const swing = (1 - e) * Math.PI * 2.5;
        const rr = r + (1 - e) * (radius * 2 + 120);
        const nx = centre.x + Math.cos(a0 + swing) * rr;
        const nz = centre.z + Math.sin(a0 + swing) * rr;
        return turnedAbout(s, s.at, -swing, nx - s.at.x, (1 - e) * drop * 0.8, nz - s.at.z);
      };
      break;
    }
    case 'grow':
    case 'pop': {
      if (kind === 'grow') slots = [...slots].sort((a, b) => a.at.y - b.at.y);
      byOrder(kind === 'grow' ? 0.8 : 0.45, kind === 'grow' ? 1 : 0.7);
      frame = (s, p) => (p <= 0 ? null : scaled(s, kind === 'grow' ? outCubic(p) : outBack(p)));
      break;
    }
    case 'scatter': {
      byOrder(1.2);
      const golden = Math.PI * (3 - Math.sqrt(5));
      const floor = box.min.y + 24;
      const from = slots.map((_s, i) => {
        const a = i * golden;
        const r = radius + 80 + (i % 5) * 36;
        return { p: new THREE.Vector3(centre.x + Math.cos(a) * r, floor, centre.z + Math.sin(a) * r), yaw: ((i * 37) % 360) * (Math.PI / 180) };
      });
      start = -0.4;
      frame = (s, p) => {
        const e = inOutCubic(clamp01(p));
        const f = from[slots.indexOf(s)];
        if (!f) return moved(s, 0, 0, 0);
        const lift = 4 * 140 * e * (1 - e);
        const x = f.p.x + (s.at.x - f.p.x) * e;
        const y = f.p.y + (s.at.y - f.p.y) * e + lift;
        const z = f.p.z + (s.at.z - f.p.z) * e;
        return turnedAbout(s, s.at, f.yaw * (1 - e), x - s.at.x, y - s.at.y, z - s.at.z);
      };
      break;
    }
    case 'wire': {
      byOrder(0.9, 0.8);
      start = -0.5;
      frame = (s, p) => {
        const e = outCubic(clamp01(p));
        const st = moved(s, 0, 0, 0);
        st.face = e >= 1 ? undefined : fadeTint(bg, 1 - e);
        st.line = e >= 1 ? undefined : [accent.r, accent.g, accent.b, 1 - e];
        return st;
      };
      break;
    }
    case 'colours': {
      const order = [...new Set(slots.map((s) => s.part.colour))];
      const count = new Map(order.map((c) => [c, slots.filter((s) => s.part.colour === c).length]));
      order.sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0));
      byGroups((s) => order.indexOf(s.part.colour), 1.0, 0.25, Math.min(0.08, 2 / Math.max(n, 1)));
      frame = (s, p) => (p <= 0 ? null : turnedAbout(s, s.at, (1 - outCubic(p)) * Math.PI, 0, drop * 0.7 * (1 - outCubic(p)), 0));
      break;
    }
    case 'rewind': {
      slots = [...slots].reverse();
      byOrder(0.9);
      start = -0.6;
      frame = (s, p) => {
        if (p >= 1) return null;
        const e = inCubic(clamp01(p));
        const st = moved(s, 0, drop * e, 0);
        st.face = e > 0 ? fadeTint(bg, e) : undefined;
        return st;
      };
      label = (t) => `${slots.filter((s) => t < s.start + s.length).length} / ${n}`;
      break;
    }
    case 'slide': {
      byOrder(0.9);
      const target = new THREE.Vector3().fromArray(look.pose.target);
      const eye = new THREE.Vector3().fromArray(look.pose.position);
      const right = new THREE.Vector3().subVectors(target, eye).cross(new THREE.Vector3().fromArray(look.pose.up)).normalize();
      const far = radius * 2 + 200;
      frame = (s, p) => {
        if (p <= 0) return null;
        const k = 1 - outCubic(p);
        const st = moved(s, -right.x * far * k, -right.y * far * k, -right.z * far * k);
        st.face = fadeTint(bg, k);
        return st;
      };
      break;
    }
  }

  const ends = slots.map((s) => s.start + s.length);
  const duration = Math.max(1, ...ends, 0) - Math.min(start, 0) + HOLD;
  const offset = Math.min(start, 0);
  const plan: PlayPlan = {
    kind,
    duration,
    count: n,
    at(t) {
      const local = t + offset;
      for (const s of slots) {
        const p = s.length > 0 ? (local - s.start) / s.length : 1;
        const st = frame(s, p >= 1 ? 1 : p, local);
        if (st && p >= 1 && kind !== 'flipbook' && kind !== 'rewind') { st.face = undefined; st.line = undefined; }
        states.set(s.part.key, st);
      }
      return states;
    },
    camera: (t) => camera(t + offset),
    label: (t) => label(t + offset),
  };
  return plan;
}
