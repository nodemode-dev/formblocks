import * as THREE from 'three';
import type { Movement, MoveKey } from './anim-types';
import type { PlayPart, PlayState } from './model-scene';
import { EASING } from './play-tools';

const SAME = 0.9999;
const SAMPLES = 24;
const v = (a: number[]): THREE.Vector3 => new THREE.Vector3(a[0] ?? 0, -(a[1] ?? 0), -(a[2] ?? 0));
const rad = THREE.MathUtils.degToRad;

interface Key { at: number; shift: THREE.Vector3; axis: THREE.Vector3; angle: number; ease: MoveKey['ease']; turn: THREE.Quaternion }

/** One movement in scene axes, ready to be asked for any time. */
class Track {
  readonly parts: Set<string>;
  readonly end: number;
  private readonly about: THREE.Vector3;
  private readonly keys: Key[];
  private readonly shift = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly axis = new THREE.Vector3();
  readonly matrix = new THREE.Matrix4();

  constructor(m: Movement) {
    this.parts = new Set(m.parts);
    this.about = v(m.about);
    const keys = m.keys.map((k): Key => { const axis = v(k.axis).normalize(); return { at: k.at, shift: v(k.shift), axis, angle: k.angle, ease: k.ease, turn: new THREE.Quaternion().setFromAxisAngle(axis, rad(k.angle)) }; });
    const first = keys[0];
    if (first && first.at > 0) keys.unshift({ at: 0, shift: new THREE.Vector3(), axis: first.axis, angle: 0, ease: 'linear', turn: new THREE.Quaternion() });
    this.keys = keys;
    this.end = keys[keys.length - 1]?.at ?? 0;
  }

  pose(t: number): THREE.Matrix4 {
    const { keys, shift, turn } = this;
    let i = 0;
    while (i + 1 < keys.length && (keys[i + 1] as Key).at <= t + 1e-6) i++;
    const a = keys[i];
    const b = keys[i + 1];
    if (!a) return this.matrix.identity();
    if (!b || b.ease === 'hold' || t <= a.at) { shift.copy(a.shift); turn.copy(a.turn); } else {
      const k = EASING[b.ease]((t - a.at) / Math.max(b.at - a.at, 1e-6));
      shift.lerpVectors(a.shift, b.shift, k);
      const along = a.axis.dot(b.axis);
      if (Math.abs(a.angle) < 1e-9) turn.setFromAxisAngle(b.axis, rad(b.angle * k));
      else if (Math.abs(b.angle) < 1e-9 || Math.abs(along) >= SAME) turn.setFromAxisAngle(this.axis.copy(a.axis), rad(a.angle + ((along < 0 ? -b.angle : b.angle) - a.angle) * k));
      else turn.slerpQuaternions(a.turn, b.turn, k);
    }
    const at = this.axis.copy(this.about).applyQuaternion(turn);
    this.matrix.makeRotationFromQuaternion(turn);
    return this.matrix.setPosition(this.about.x + shift.x - at.x, this.about.y + shift.y - at.y, this.about.z + shift.z - at.z);
  }
}

export interface MovementPlan {
  end: number;
  /** Moves the states a moment has; answers the same map. */
  apply(t: number, states: Map<string, PlayState | null>): Map<string, PlayState | null>;
  /** Everywhere the moved parts go. */
  reach: THREE.Box3;
}

/** The part movements of an animation over whatever else its clips do with the parts. */
export function movementPlan(moves: Movement[] | undefined, parts: PlayPart[]): MovementPlan | null {
  const tracks = (moves ?? []).filter((m) => m.keys.length && m.parts.length).map((m) => new Track(m));
  if (!tracks.length) return null;
  const own = parts.flatMap((p) => { const mine = tracks.filter((t) => t.parts.has(p.id)); return mine.length ? [{ part: p, mine }] : []; });
  const held = new Map<string, THREE.Matrix4>(own.map(({ part }) => [part.key, new THREE.Matrix4()]));
  const states = new Map<string, PlayState>();
  const end = Math.max(...tracks.map((t) => t.end));
  const by = new THREE.Matrix4();
  const reach = new THREE.Box3();
  const box = new THREE.Box3();
  for (let i = 0; i <= SAMPLES; i++) {
    for (const t of tracks) t.pose((end * i) / SAMPLES);
    for (const { part, mine } of own) {
      by.identity();
      for (const t of mine) by.multiply(t.matrix);
      reach.union(box.copy(part.box).applyMatrix4(by));
    }
  }
  return {
    end,
    reach,
    apply(t, all) {
      for (const track of tracks) track.pose(t);
      for (const { part, mine } of own) {
        const st = all.get(part.key);
        const matrix = held.get(part.key);
        if (!st || !matrix) continue;
        by.identity();
        for (const track of mine) by.multiply(track.matrix);
        matrix.multiplyMatrices(by, st.matrix);
        const made = states.get(part.key) ?? { matrix };
        Object.assign(made, st, { matrix });
        states.set(part.key, made);
        all.set(part.key, made);
      }
      return all;
    },
  };
}
