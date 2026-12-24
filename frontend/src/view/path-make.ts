import * as THREE from 'three';
import type { PathKey } from './anim-types';
import type { CameraPose } from './camera';

export const READY_PATHS = ['ring', 'over', 'low', 'spiral', 'zoom'] as const;
export type ReadyPath = typeof READY_PATHS[number];

export interface MadePath { keys: PathKey[]; smooth: boolean; closed: boolean; steady: boolean }

const FIT = 0.92;
const FOV = 40;
const CLEAR = 12;
const SETTLE = 0.004;
const RECORD_KEYS = 40;
const rad = THREE.MathUtils.degToRad;

/** A path that suits any model: it starts on the side the view is on and looks at the model's middle. */
export function readyPath(kind: ReadyPath, box: THREE.Box3, pose: CameraPose, aspect: number): MadePath {
  const middle = box.getCenter(new THREE.Vector3());
  const radius = Math.max(40, box.getSize(new THREE.Vector3()).length() / 2);
  const whole = (radius * FIT) / Math.sin(Math.atan(Math.tan(rad(FOV) / 2) * Math.min(1, aspect || 1)));
  const back = new THREE.Vector3().fromArray(pose.position).sub(new THREE.Vector3().fromArray(pose.target));
  const side = Math.hypot(back.x, back.z) > 1e-3 ? Math.atan2(back.x, back.z) : Math.PI / 4;
  const spot = (turn: number, rise: number, share: number, at: number): PathKey => {
    const level = Math.cos(rad(rise)) * whole * share;
    const place = [middle.x + Math.sin(side + rad(turn)) * level, Math.max(box.min.y + CLEAR, middle.y + Math.sin(rad(rise)) * whole * share), middle.z + Math.cos(side + rad(turn)) * level];
    return { position: place, target: middle.toArray(), fov: FOV, at };
  };
  const row = (count: number, seconds: number, make: (share: number, at: number) => PathKey): PathKey[] =>
    Array.from({ length: count }, (_v, i) => make(i / (count - 1), (seconds * i) / (count - 1)));
  switch (kind) {
    case 'ring':
      return { smooth: true, closed: true, steady: true, keys: Array.from({ length: 8 }, (_v, i) => spot(i * 45, 25, 1, i)) };
    case 'over':
      return { smooth: true, closed: false, steady: true, keys: row(5, 6, (k, at) => {
        const arc = rad(14 + 152 * k);
        const tilt = rad(62);
        const along = Math.cos(arc);
        const across = Math.sin(arc) * Math.cos(tilt);
        return spot(Math.atan2(across, along) * THREE.MathUtils.RAD2DEG, Math.asin(Math.sin(arc) * Math.sin(tilt)) * THREE.MathUtils.RAD2DEG, 1.05 - 0.2 * Math.sin(arc), at);
      }) };
    case 'low':
      return { smooth: true, closed: false, steady: true, keys: row(5, 6, (k, at) => spot(-65 + 130 * k, 3, 0.95 - 0.2 * Math.sin(Math.PI * k), at)) };
    case 'spiral':
      return { smooth: true, closed: false, steady: true, keys: row(13, 12, (k, at) => spot(540 * k, 4 + 50 * k, 1.1 - 0.2 * k, at)) };
    default:
      return { smooth: true, closed: false, steady: true, keys: row(3, 4, (k, at) => spot(28 * k, 22 - 6 * k, 1.5 - 1.02 * k, at)) };
  }
}

export interface Sample { at: number; position: number[]; target: number[]; fov: number }

const lerpGap = (a: number[], b: number[], p: number[], k: number): number => Math.hypot(...[0, 1, 2].map((c) => (a[c] ?? 0) + ((b[c] ?? 0) - (a[c] ?? 0)) * k - (p[c] ?? 0)));

/** The fewest points that keep a recorded move, in place and in time. Standing still before the first and after the last move is cut. */
export function simplified(samples: Sample[]): MadePath | null {
  const reach = samples.reduce((most, s) => Math.max(most, Math.hypot(...[0, 1, 2].map((c) => (s.position[c] ?? 0) - (s.target[c] ?? 0)))), 1);
  const off = (a: Sample, b: Sample): boolean => lerpGap(a.position, a.position, b.position, 0) > reach * SETTLE || lerpGap(a.target, a.target, b.target, 0) > reach * SETTLE || Math.abs(a.fov - b.fov) > 0.2;
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last) return null;
  let from = samples.findIndex((s) => off(first, s));
  if (from < 0) return null;
  from = Math.max(0, from - 1);
  let to = samples.length - 1;
  while (to > from + 1 && !off(last, samples[to - 1] as Sample)) to--;
  const run = samples.slice(from, to + 1);
  if (run.length < 2) return null;
  const keep = new Set([0, run.length - 1]);
  const spans: Array<{ a: number; b: number; worst: number; at: number }> = [];
  const measure = (a: number, b: number): void => {
    const p = run[a] as Sample;
    const q = run[b] as Sample;
    let worst = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const s = run[i] as Sample;
      const k = (s.at - p.at) / Math.max(1e-6, q.at - p.at);
      const d = Math.max(lerpGap(p.position, q.position, s.position, k), lerpGap(p.target, q.target, s.target, k), Math.abs(p.fov + (q.fov - p.fov) * k - s.fov) * reach * 0.01);
      if (d > worst) { worst = d; at = i; }
    }
    if (at > 0) spans.push({ a, b, worst, at });
  };
  measure(0, run.length - 1);
  while (keep.size < RECORD_KEYS && spans.length) {
    spans.sort((x, y) => y.worst - x.worst);
    const s = spans.shift();
    if (!s || s.worst < reach * 0.03) break;
    keep.add(s.at);
    measure(s.a, s.at);
    measure(s.at, s.b);
  }
  const begin = (run[0] as Sample).at;
  const keys = [...keep].sort((a, b) => a - b).map((i) => {
    const s = run[i] as Sample;
    return { position: s.position, target: s.target, fov: s.fov, at: Number((s.at - begin).toFixed(3)) };
  });
  return { smooth: true, closed: false, steady: false, keys };
}
