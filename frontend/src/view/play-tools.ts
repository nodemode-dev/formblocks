import * as THREE from 'three';
import type { Ease } from './anim-types';
import type { CameraPose } from './camera';
import type { PlayPart, PlayState } from './model-scene';

export const UP = new THREE.Vector3(0, 1, 0);
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x: number): number => { const k = clamp01(x); return k * k * (3 - 2 * k); };
export const outCubic = (x: number): number => 1 - (1 - x) ** 3;
export const inCubic = (x: number): number => x ** 3;
export const inOutCubic = (x: number): number => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
/** Passes its end by 5.3 percent and comes back. */
export const outBack = (x: number): number => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
export const outSpring = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-7 * x) * Math.cos(x * 11));

export function outBounce(x: number): number {
  const land = 0.72;
  if (x < land) return (x / land) ** 2;
  const q = (x - land) / (1 - land);
  return 1 - 0.06 * 4 * q * (1 - q);
}

export const EASING: Record<Ease, (x: number) => number> = {
  linear: (x) => x,
  in: inCubic,
  out: outCubic,
  'in-out': inOutCubic,
  bounce: outBounce,
  spring: outSpring,
  back: outBack,
};

/** One part's place in a plan. `at` is its LDraw origin, `mid` the middle of its bounds; `matrix` is the one its state holds. */
export interface Slot {
  part: PlayPart;
  start: number;
  length: number;
  at: THREE.Vector3;
  mid: THREE.Vector3;
  box: THREE.Box3;
  matrix: THREE.Matrix4;
  state: PlayState;
  group: number;
}

const tmp = new THREE.Matrix4();
const tmp2 = new THREE.Matrix4();

export function slotOf(part: PlayPart): Slot {
  const matrix = new THREE.Matrix4().copy(part.world);
  return { part, start: 0, length: 1, at: new THREE.Vector3().setFromMatrixPosition(part.world), mid: part.box.getCenter(new THREE.Vector3()), box: part.box, matrix, state: { matrix }, group: 0 };
}

/** Building order: by step, then as placed. */
export function inBuildOrder(parts: PlayPart[]): PlayPart[] {
  return [...parts].sort((a, b) => a.step - b.step || a.order - b.order);
}

export function resting(s: Slot): PlayState {
  s.matrix.copy(s.part.world);
  return s.state;
}

export function moved(s: Slot, dx: number, dy: number, dz: number): PlayState {
  s.matrix.makeTranslation(dx, dy, dz).multiply(s.part.world);
  return s.state;
}

export function scaled(s: Slot, about: THREE.Vector3, k: number): PlayState {
  const f = Math.max(k, 0.001);
  s.matrix.makeTranslation(about.x, about.y, about.z).multiply(tmp.makeScale(f, f, f)).multiply(tmp2.makeTranslation(-about.x, -about.y, -about.z)).multiply(s.part.world);
  return s.state;
}

export function turned(s: Slot, about: THREE.Vector3, angle: number, dx: number, dy: number, dz: number): PlayState {
  s.matrix.makeTranslation(about.x + dx, about.y + dy, about.z + dz).multiply(tmp.makeRotationY(angle)).multiply(tmp2.makeTranslation(-about.x, -about.y, -about.z)).multiply(s.part.world);
  return s.state;
}

/** The seconds a build of this many parts takes, about 4 to 40. */
export function budget(count: number): number {
  return THREE.MathUtils.clamp(2 + count * 0.25, 4, 40);
}

export function inTurn(slots: Slot[], length: number, total: number, from = 0): void {
  const gap = slots.length > 1 ? Math.min(length, Math.max(0.02, (total - length) / (slots.length - 1))) : 0;
  slots.forEach((s, i) => { s.start = from + i * gap; s.length = length; });
}

export interface Pacing { length: number; pause: number; stagger: number; most?: number }

/** Groups one after another, their members a little apart, squeezed to `most` seconds. The slots arrive already in order. */
export function inGroups(slots: Slot[], key: (s: Slot) => number, pace: Pacing): number {
  const groups = new Map<number, Slot[]>();
  for (const s of slots) groups.set(key(s), [...(groups.get(key(s)) ?? []), s]);
  const wave = (m: number): number => Math.min((m - 1) * pace.stagger, Math.max(0.9, m * 0.012));
  let total = 0;
  for (const members of groups.values()) total += pace.length + wave(members.length) + pace.pause;
  const most = pace.most ?? 40;
  const k = Math.min(1, most / Math.max(total, 1e-3));
  let t = 0;
  let index = 0;
  for (const g of [...groups.keys()].sort((a, b) => a - b)) {
    const members = groups.get(g) ?? [];
    const step = members.length > 1 ? wave(members.length) / (members.length - 1) : 0;
    members.forEach((s, i) => { s.start = (t + i * step) * k; s.length = Math.max(pace.length * k, Math.min(pace.length, 0.3)); s.group = index; });
    t += pace.length + wave(members.length) + pace.pause;
    index++;
  }
  return groups.size;
}

export function endOf(slots: Slot[]): number {
  let end = 0;
  for (const s of slots) end = Math.max(end, s.start + s.length);
  return end;
}

const LAYER = 8;
const STUD = 4;

/** The layer a part stands in, by the bottom of its bounds in plate heights, whatever its origin. */
export function layerOf(s: Slot, floor: number): number {
  return Math.round((s.box.min.y - floor) / LAYER);
}

export function bottomUp(a: Slot, b: Slot): number {
  return Math.round((a.box.min.y - b.box.min.y) / LAYER) || a.part.step - b.part.step || a.part.order - b.part.order;
}

/** True when `over` stands above `under`, so lifting `under` straight up would run into it. */
export function standsOver(over: Slot, under: Slot): boolean {
  const a = over.box;
  const b = under.box;
  return a.min.y >= b.max.y - STUD - 1 && a.min.x < b.max.x - 1 && a.max.x > b.min.x + 1 && a.min.z < b.max.z - 1 && a.max.z > b.min.z + 1;
}

const PAIRS_MOST = 1500;

/** An order that takes a model apart without a part ever hanging or being lifted through another: the last placed first, once nothing stands on it. */
export function liftOrder(slots: Slot[]): Slot[] {
  if (slots.length > PAIRS_MOST) return [...slots].sort(bottomUp).reverse();
  const waiting = new Map<Slot, number>();
  for (const s of slots) waiting.set(s, slots.reduce((n, o) => (o !== s && standsOver(o, s) ? n + 1 : n), 0));
  const left = [...slots];
  const out: Slot[] = [];
  while (left.length) {
    let at = left.length - 1;
    while (at > 0 && waiting.get(left[at] as Slot)) at--;
    const s = left.splice(waiting.get(left[at] as Slot) ? left.length - 1 : at, 1)[0] as Slot;
    out.push(s);
    for (const o of left) if (standsOver(s, o)) waiting.set(o, (waiting.get(o) ?? 1) - 1);
  }
  return out;
}

export function rotatedPose(base: CameraPose, angle: number): CameraPose {
  const target = new THREE.Vector3().fromArray(base.target);
  const pos = new THREE.Vector3().fromArray(base.position).sub(target).applyAxisAngle(UP, angle).add(target);
  const up = new THREE.Vector3().fromArray(base.up).applyAxisAngle(UP, angle);
  return { ...base, position: pos.toArray(), up: up.toArray() };
}

export function lerpPose(a: CameraPose, b: CameraPose, k: number): CameraPose {
  const mix = (x: number[], y: number[]): number[] => x.map((n, i) => n + ((y[i] ?? n) - n) * k);
  return { ...a, position: mix(a.position, b.position), target: mix(a.target, b.target), up: mix(a.up, b.up), fov: a.fov + (b.fov - a.fov) * k };
}

/** A camera that holds the boxes of every moment from `from` to `to`, moving no more than it must and softly, with `base` at rest. */
export function heldInView(base: CameraPose, boxesAt: (t: number) => THREE.Box3[], from: number, to: number, aspect: number): (t: number) => CameraPose {
  const count = 40;
  const wanted = Array.from({ length: count + 1 }, (_, i) => posedAround(base, boxesAt(from + ((to - from) * i) / count), aspect));
  const at = (i: number): CameraPose => wanted[Math.max(0, Math.min(count, i))] as CameraPose;
  const soft = wanted.map((_, i) => {
    const side = Math.min(3, i, count - i);
    let pose = at(i - side);
    for (let k = 1; k <= side * 2; k++) pose = lerpPose(pose, at(i - side + k), 1 / (k + 1));
    return pose;
  });
  return (t) => gliding(soft, clamp01((t - from) / Math.max(to - from, 1e-6)) * count);
}

/** The pose at `x`, counted in poses, on a curve near them all whose speed and acceleration never jump. */
function gliding(poses: CameraPose[], x: number): CameraPose {
  const i = Math.min(poses.length - 2, Math.floor(x));
  const u = x - i;
  const shares = [(1 - u) ** 3 / 6, (3 * u ** 3 - 6 * u ** 2 + 4) / 6, (-3 * u ** 3 + 3 * u ** 2 + 3 * u + 1) / 6, u ** 3 / 6];
  const four = shares.map((_, k) => poses[Math.max(0, Math.min(poses.length - 1, i - 1 + k))] as CameraPose);
  const mix = (of: (p: CameraPose) => number[]): number[] => [0, 1, 2].map((n) => four.reduce((sum, p, k) => sum + (of(p)[n] ?? 0) * (shares[k] ?? 0), 0));
  return { ...(four[1] as CameraPose), position: mix((p) => p.position), target: mix((p) => p.target), up: mix((p) => p.up), fov: four.reduce((sum, p, k) => sum + p.fov * (shares[k] ?? 0), 0) };
}

const SOFT_RATE = 15;
const SOFT_SIDE = 4;

/** The same camera without jolts, worked out when it is first asked for. */
export function softened(camera: (t: number) => CameraPose, duration: number): (t: number) => CameraPose {
  let poses: CameraPose[] | null = null;
  const count = Math.max(2, Math.ceil(duration * SOFT_RATE));
  const make = (): CameraPose[] => {
    let made = Array.from({ length: count + 1 }, (_, i) => camera((duration * i) / count));
    for (let round = 0; round < 2; round++) {
      const from = made;
      made = from.map((_, i) => {
        const side = Math.min(SOFT_SIDE, i, count - i);
        let pose = from[i - side] as CameraPose;
        for (let k = 1; k <= side * 2; k++) pose = lerpPose(pose, from[i - side + k] as CameraPose, 1 / (k + 1));
        return pose;
      });
    }
    return made;
  };
  return (t) => gliding((poses ??= make()), clamp01(t / duration) * count);
}

/** How far along `dir` a ray from inside or below `box` leaves it for good. */
export function leaves(box: THREE.Box3, from: THREE.Vector3, dir: THREE.Vector3): number {
  let out = Infinity;
  for (const a of ['x', 'y', 'z'] as const) if (Math.abs(dir[a]) > 1e-6) out = Math.min(out, ((dir[a] > 0 ? box.max[a] : box.min[a]) - from[a]) / dir[a]);
  return Number.isFinite(out) ? Math.max(0, out) : 0;
}

const LOOKS_BACK = 400;
const TURNS = [[0, 0], [0, 20], [25, 10], [-25, 10], [0, 40], [50, 20], [-50, 20], [90, 20], [-90, 20], [135, 20], [-135, 20], [180, 20]] as const;

/** For each slot in turn, the way from it to a camera that no part already there blocks, as near to `toward` as it can be. */
export function clearWays(slots: Slot[], toward: THREE.Vector3): THREE.Vector3[] {
  const flat = Math.atan2(toward.z, toward.x);
  const tilt = Math.asin(THREE.MathUtils.clamp(toward.y, -1, 1));
  const ways = TURNS.map(([turn, up]) => {
    if (!turn && !up) return toward.clone();
    const a = flat + THREE.MathUtils.degToRad(turn);
    const b = Math.min(1.45, tilt + THREE.MathUtils.degToRad(up));
    return new THREE.Vector3(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a));
  });
  const ray = new THREE.Ray();
  return slots.map((s, i) => {
    ray.origin.set(s.mid.x, s.box.max.y, s.mid.z);
    const there = slots.slice(Math.max(0, i - LOOKS_BACK), i);
    return ways.find((way) => { ray.direction.copy(way); return !there.some((o) => ray.intersectsBox(o.box)); }) ?? toward;
  });
}

/** The pose looking the same way as `base`, only as far back and aside as it takes to hold every box. */
export function posedAround(base: CameraPose, boxes: Iterable<THREE.Box3>, aspect: number, margin = 1.12): CameraPose {
  const target = new THREE.Vector3().fromArray(base.target);
  const back = new THREE.Vector3().fromArray(base.position).sub(target);
  const distance = back.length();
  back.normalize();
  const right = new THREE.Vector3().fromArray(base.up).cross(back).normalize();
  const up = new THREE.Vector3().crossVectors(back, right);
  const tanV = Math.tan(THREE.MathUtils.degToRad(base.fov) / 2) / margin;
  const tanH = tanV * aspect;
  const c = new THREE.Vector3();
  const reach = { l: -Infinity, r: -Infinity, b: -Infinity, t: -Infinity };
  let nearest = 0;
  const flat = base.orthographic ? 0 : 1;
  for (const box of boxes) {
    for (let i = 0; i < 8; i++) {
      c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(target);
      const x = c.dot(right);
      const y = c.dot(up);
      const z = c.dot(back) * flat;
      reach.l = Math.max(reach.l, -x + z * tanH);
      reach.r = Math.max(reach.r, x + z * tanH);
      reach.b = Math.max(reach.b, -y + z * tanV);
      reach.t = Math.max(reach.t, y + z * tanV);
      nearest = Math.max(nearest, z);
    }
  }
  if (!Number.isFinite(reach.l)) return base;
  const far = Math.max(distance, (reach.l + reach.r) / (2 * tanH), (reach.b + reach.t) / (2 * tanV), nearest + 40);
  const aside = (low: number, high: number): number => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, 0)));
  const x = aside(reach.r - far * tanH, far * tanH - reach.l);
  const y = aside(reach.t - far * tanV, far * tanV - reach.b);
  const at = target.addScaledVector(right, x).addScaledVector(up, y);
  return { ...base, target: at.toArray(), position: at.clone().addScaledVector(back, far).toArray() };
}
