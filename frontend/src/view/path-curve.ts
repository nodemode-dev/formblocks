import * as THREE from 'three';
import type { PathKey } from './anim-types';
import type { CameraPose } from './camera';
import { glide } from './ease';

export interface CurveShape { smooth: boolean; closed: boolean; steady: boolean }

export interface PathCurve {
  /** Seconds from the first point to the end, the way back of a closed path included. */
  readonly seconds: number;
  /** The way flown, in scene units. */
  readonly length: number;
  /** The seconds at which the camera passes each point; the seconds given are ignored on a steady path. */
  readonly times: number[];
  readonly closed: boolean;
  /** The camera at a moment; before the start and after the end the nearest end, on a closed path the next round. */
  at(seconds: number): CameraPose;
  /** Places along the way, evenly spread between the points: x, y, z after each other. */
  line(perSegment?: number): number[];
  /** Where on the way a place of `line` is: the segment and the share of it. */
  near(point: THREE.Vector3): { segment: number; share: number; seconds: number };
  place(segment: number, share: number): PathKey;
}

const FINE = 64;
const FINE_KEYS = 60;
const COARSE = 24;
const TURN_SHARE = 0.1;
const ZONE = Math.sin(THREE.MathUtils.degToRad(60));
const SHARP = 4;
const LEAST = 1e-6;
const TAU = Math.PI * 2;

const wrap = (a: number): number => a - TAU * Math.round(a / TAU);
const gap = (a: number[], b: number[]): number => Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0));

export function closingGap(keys: PathKey[]): number {
  const last = keys[keys.length - 1]?.at ?? 0;
  return keys.length > 1 ? last / (keys.length - 1) : 0;
}

export const pathSeconds = (keys: PathKey[], closed: boolean): number => (keys[keys.length - 1]?.at ?? 0) + (closed ? closingGap(keys) : 0);

/** The up direction of a camera that looks along `forward` with its heading (the compass direction it faces) given. */
export function upFor(forward: THREE.Vector3, heading: number, out: THREE.Vector3): THREE.Vector3 {
  const down = THREE.MathUtils.clamp(forward.y, -1, 1);
  const flat = Math.sqrt(Math.max(0, 1 - down * down));
  out.set(-down * Math.sin(heading), flat, -down * Math.cos(heading));
  out.addScaledVector(forward, -out.dot(forward));
  return out.lengthSq() < LEAST ? out.set(Math.sin(heading), 0, Math.cos(heading)) : out.normalize();
}

function slopes(values: number[], steps: number[], closed: boolean): number[] {
  const n = values.length;
  const spans = steps.length;
  const rise = steps.map((h, i) => ((values[(i + 1) % n] ?? 0) - (values[i] ?? 0)) / h);
  return values.map((_v, i) => {
    const before = i > 0 ? i - 1 : closed ? spans - 1 : -1;
    const after = i < spans ? i : -1;
    if (before < 0) return rise[after] ?? 0;
    if (after < 0) return rise[before] ?? 0;
    const a = rise[before] ?? 0;
    const b = rise[after] ?? 0;
    if (a * b <= 0) return 0;
    const ha = steps[before] ?? 1;
    const hb = steps[after] ?? 1;
    const wa = 2 * hb + ha;
    const wb = hb + 2 * ha;
    return (wa + wb) / (wa / a + wb / b);
  });
}

function hermite(a: number, b: number, ma: number, mb: number, h: number, s: number): number {
  const s2 = s * s;
  const s3 = s2 * s;
  return a * (2 * s3 - 3 * s2 + 1) + ma * h * (s3 - 2 * s2 + s) + b * (3 * s2 - 2 * s3) + mb * h * (s3 - s2);
}

function tangents(points: number[][], steps: number[], closed: boolean): number[][] {
  const n = points.length;
  const spans = steps.length;
  const run = (i: number, c: number): number => ((points[(i + 1) % n]?.[c] ?? 0) - (points[i]?.[c] ?? 0)) / (steps[i] ?? 1);
  const inner = (i: number, c: number): number => {
    const before = i > 0 ? i - 1 : spans - 1;
    const ha = steps[before] ?? 1;
    const hb = steps[i] ?? 1;
    const a = run(before, c);
    const b = run(i, c);
    return (a * hb + b * ha) / (ha + hb);
  };
  const out = points.map((_p, i) => [0, 1, 2].map((c) => (closed || (i > 0 && i < n - 1) ? inner(i, c) : run(i ? spans - 1 : 0, c))));
  if (!closed && n > 2) {
    out[0] = [0, 1, 2].map((c) => (3 * run(0, c) - (out[1]?.[c] ?? 0)) / 2);
    out[n - 1] = [0, 1, 2].map((c) => (3 * run(spans - 1, c) - (out[n - 2]?.[c] ?? 0)) / 2);
  }
  return out;
}

/** The way a camera flies through its points, in scene axes. A pure function of time: the line drawn is the line flown. */
export function makePathCurve(shape: CurveShape, keys: PathKey[]): PathCurve {
  const n = keys.length;
  const closed = shape.closed && n > 2;
  const spans = Math.max(1, closed ? n : n - 1);
  const key = (i: number): PathKey => keys[((i % n) + n) % n] as PathKey;
  const reach = Math.max(1, keys.reduce((sum, k) => sum + gap(k.position, k.target), 0) / Math.max(1, n));
  const steps = Array.from({ length: spans }, (_v, i) => Math.sqrt(Math.max(gap(key(i).position, key(i + 1).position), gap(key(i).target, key(i + 1).target) * 0.5, reach * 1e-3)));
  const eyes = keys.map((k) => k.position);
  const aims = keys.map((k) => k.target);
  const eyeRun = tangents(eyes, steps, closed);
  const aimRun = tangents(aims, steps, closed);
  const lensRun = slopes(keys.map((k) => k.fov), steps, closed);

  const triple = (points: number[][], runs: number[][], i: number, s: number, out: THREE.Vector3): THREE.Vector3 => {
    const a = points[i % n] as number[];
    const b = points[(i + 1) % n] as number[];
    if (!shape.smooth || n < 3) return out.set((a[0] ?? 0) + ((b[0] ?? 0) - (a[0] ?? 0)) * s, (a[1] ?? 0) + ((b[1] ?? 0) - (a[1] ?? 0)) * s, (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * s);
    const ma = runs[i % n] as number[];
    const mb = runs[(i + 1) % n] as number[];
    const h = steps[i] ?? 1;
    return out.set(
      hermite(a[0] ?? 0, b[0] ?? 0, ma[0] ?? 0, mb[0] ?? 0, h, s),
      hermite(a[1] ?? 0, b[1] ?? 0, ma[1] ?? 0, mb[1] ?? 0, h, s),
      hermite(a[2] ?? 0, b[2] ?? 0, ma[2] ?? 0, mb[2] ?? 0, h, s),
    );
  };
  const lens = (i: number, s: number): number => hermite(key(i).fov, key(i + 1).fov, lensRun[i % n] ?? 0, lensRun[(i + 1) % n] ?? 0, steps[i] ?? 1, s);

  const fine = n > FINE_KEYS ? COARSE : FINE;
  const count = spans * fine;
  const run = new Float64Array(count + 1);
  const facing = new Float64Array(count + 1);
  const sine = new Float64Array(count + 1);
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const look = new THREE.Vector3();
  const lastEye = new THREE.Vector3();
  const lastLook = new THREE.Vector3();
  let length = 0;
  let known = false;
  for (let j = 0; j <= count; j++) {
    const i = Math.min(spans - 1, Math.floor(j / fine));
    const s = j / fine - i;
    triple(eyes, eyeRun, i, s, eye);
    triple(aims, aimRun, i, s, aim);
    look.subVectors(aim, eye);
    if (look.lengthSq() < LEAST) look.copy(lastLook.lengthSq() ? lastLook : look.set(0, 0, -1));
    look.normalize();
    if (j) {
      const step = eye.distanceTo(lastEye);
      length += step;
      run[j] = (run[j - 1] ?? 0) + Math.max(step, lastLook.angleTo(look) * reach * TURN_SHARE);
    }
    const flat = Math.hypot(look.x, look.z);
    sine[j] = look.y;
    if (flat > 1e-4) {
      const now = Math.atan2(look.x, look.z);
      if (known) facing[j] = (facing[j - 1] ?? 0) + wrap(now - (facing[j - 1] ?? 0));
      else { for (let k = 0; k <= j; k++) facing[k] = now; known = true; }
    } else if (known) facing[j] = facing[j - 1] ?? 0;
    lastEye.copy(eye);
    lastLook.copy(look);
  }

  const zones: Array<{ from: number; to: number }> = [];
  for (let j = 0; j <= count; j++) {
    if (Math.abs(sine[j] ?? 0) <= ZONE) continue;
    const from = j;
    while (j < count && Math.abs(sine[j + 1] ?? 0) > ZONE) j++;
    let most = 0;
    for (let k = from + 1; k <= j; k++) most = Math.max(most, Math.abs((facing[k] ?? 0) - (facing[k - 1] ?? 0)) / Math.max(LEAST, (run[k] ?? 0) - (run[k - 1] ?? 0)));
    const wide = Math.max(LEAST, (run[j] ?? 0) - (run[from] ?? 0));
    const mean = Math.abs((facing[j] ?? 0) - (facing[from] ?? 0)) / wide;
    if (j > from + 1 && most * wide > 0.5 && most > SHARP * mean) zones.push({ from, to: j });
  }
  for (const z of zones) {
    const a = facing[z.from] ?? 0;
    const b = facing[z.to] ?? 0;
    const start = run[z.from] ?? 0;
    const wide = Math.max(LEAST, (run[z.to] ?? 0) - start);
    for (let k = z.from; k <= z.to; k++) facing[k] = a + (b - a) * glide(((run[k] ?? 0) - start) / wide);
  }

  const total = run[count] ?? 0;
  const seconds = Math.max(LEAST, pathSeconds(keys, closed));
  const knots = Array.from({ length: spans + 1 }, (_v, i) => run[i * fine] ?? 0);
  const given = Array.from({ length: spans + 1 }, (_v, i) => (i < n ? key(i).at : seconds));
  const waits = given.slice(1).map((t, i) => Math.max(LEAST, t - (given[i] ?? 0)));
  const pace = slopes(knots, waits, false);
  if (closed && knots.length > 1) {
    const a = (knots[1] ?? 0) / (waits[0] ?? 1);
    const b = ((knots[spans] ?? 0) - (knots[spans - 1] ?? 0)) / (waits[spans - 1] ?? 1);
    pace[0] = pace[spans] = a * b > 0 ? (2 * a * b) / (a + b) : 0;
  }
  const steady = shape.steady && total > LEAST;
  const times = knots.slice(0, n).map((r, i) => (steady ? (r / total) * seconds : given[i] ?? 0));

  const runAt = (t: number): number => {
    if (steady) return (t / seconds) * total;
    let i = 0;
    while (i < spans - 1 && t >= (given[i + 1] ?? 0)) i++;
    const h = waits[i] ?? 1;
    return hermite(knots[i] ?? 0, knots[i + 1] ?? 0, pace[i] ?? 0, pace[i + 1] ?? 0, h, THREE.MathUtils.clamp((t - (given[i] ?? 0)) / h, 0, 1));
  };
  const sampleAt = (t: number): number => {
    if (total <= LEAST) return (t / seconds) * count;
    const r = THREE.MathUtils.clamp(runAt(t), 0, total);
    let lo = 0;
    let hi = count;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((run[mid] ?? 0) <= r) lo = mid;
      else hi = mid;
    }
    const wide = (run[hi] ?? 0) - (run[lo] ?? 0);
    return lo + (wide > 0 ? (r - (run[lo] ?? 0)) / wide : 0);
  };
  const poseAt = (j: number): CameraPose => {
    const i = Math.min(spans - 1, Math.floor(j / fine));
    const s = THREE.MathUtils.clamp(j / fine - i, 0, 1);
    triple(eyes, eyeRun, i, s, eye);
    triple(aims, aimRun, i, s, aim);
    look.subVectors(aim, eye);
    if (look.lengthSq() < LEAST) aim.copy(eye).add(look.set(0, 0, -1));
    look.normalize();
    const lo = Math.min(count - 1, Math.floor(j));
    const flat = Math.hypot(look.x, look.z);
    const inZone = zones.some((z) => j > z.from && j < z.to);
    const heading = inZone || flat < 1e-4 ? (facing[lo] ?? 0) + ((facing[lo + 1] ?? 0) - (facing[lo] ?? 0)) * (j - lo) : Math.atan2(look.x, look.z);
    const up = upFor(look, heading, new THREE.Vector3());
    return { position: eye.toArray(), target: aim.toArray(), up: up.toArray(), fov: lens(i, s), orthographic: false };
  };

  return {
    seconds, length, times, closed,
    at(t) {
      const asked = Number.isFinite(t) ? t : 0;
      const now = closed && (asked < 0 || asked > seconds) ? asked - seconds * Math.floor(asked / seconds) : THREE.MathUtils.clamp(asked, 0, seconds);
      return poseAt(sampleAt(now));
    },
    line(perSegment = 24) {
      const out: number[] = [];
      const each = shape.smooth && n > 2 ? perSegment : 1;
      for (let i = 0; i < spans; i++) for (let k = 0; k < each; k++) out.push(...triple(eyes, eyeRun, i, k / each, eye).toArray());
      out.push(...triple(eyes, eyeRun, spans - 1, 1, eye).toArray());
      return out;
    },
    near(point) {
      let best = 0;
      let least = Infinity;
      for (let j = 0; j <= count; j++) {
        const i = Math.min(spans - 1, Math.floor(j / fine));
        const d = triple(eyes, eyeRun, i, j / fine - i, eye).distanceToSquared(point);
        if (d < least) { least = d; best = j; }
      }
      const segment = Math.min(spans - 1, Math.floor(best / fine));
      const share = best / fine - segment;
      const from = times[segment] ?? 0;
      const to = segment + 1 < n ? times[segment + 1] ?? seconds : seconds;
      return { segment, share, seconds: from + (to - from) * share };
    },
    place(segment, share) {
      const i = THREE.MathUtils.clamp(segment, 0, spans - 1);
      const position = triple(eyes, eyeRun, i, share, eye).toArray();
      const target = triple(aims, aimRun, i, share, aim).toArray();
      const from = key(i).at;
      const to = i + 1 < n ? key(i + 1).at : seconds;
      return { position, target, fov: lens(i, share), at: from + (to - from) * share };
    },
  };
}
