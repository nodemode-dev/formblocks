import * as THREE from 'three';
import type { Tint } from './batch';
import type { CameraPose } from './camera';
import type { PlayState } from './model-scene';
import type { PlayKind, PlayLook } from './play';
import {
  bottomUp, budget, clamp01, clearWays, endOf, heldInView, inCubic, inGroups, inOutCubic, inTurn, layerOf, leaves, lerpPose, liftOrder, moved, outBack, outCubic,
  resting, rotatedPose, scaled, smooth, softened, standsOver, turned, type Slot,
} from './play-tools';

export interface KindContext {
  /** In building order. */
  slots: Slot[];
  look: PlayLook;
  box: THREE.Box3;
  centre: THREE.Vector3;
  radius: number;
  height: number;
  /** How much of its own time the kind takes: 0.5 brings the parts twice as close together. */
  pace: number;
}

/** How a kind moves: `frame` gives a part's state from its own progress (0 to 1) and the time; null is not there. */
export interface Motion {
  slots: Slot[];
  frame(s: Slot, p: number, t: number): PlayState | null;
  camera?(t: number): CameraPose;
  label?(t: number): string;
  duration?: number;
  /** How far from the model a part may be, in LDU. */
  reach: number;
}

const SET_DOWN = 30;
const DARK_LINE = new THREE.Color('#26303d');
const LIGHT_LINE = new THREE.Color('#c9d2de');
const light = (b: THREE.Color): boolean => b.r * 0.2126 + b.g * 0.7152 + b.b * 0.0722 > 0.18;
const outlineOn = (b: THREE.Color): THREE.Color => (light(b) ? DARK_LINE : LIGHT_LINE);
const tint = (c: THREE.Color, a: number): Tint => [c.r, c.g, c.b, clamp01(a)];
const over = (p: number): number => inOutCubic(clamp01(p / 0.68));
const down = (p: number): number => smooth((p - 0.62) / 0.38);

function seen(st: PlayState, opacity: number): PlayState {
  st.opacity = clamp01(opacity);
  return st;
}

export function arrived(slots: Slot[]): (t: number) => string {
  return (t) => `${slots.filter((s) => t >= s.start && t > 0).length} / ${slots.length}`;
}

function dropHeight(c: KindContext): number {
  return Math.max(c.height * 1.5, 160) + 120;
}

function rain(c: KindContext): Motion {
  const { slots } = c;
  inTurn(slots, 0.95, budget(slots.length) * c.pace);
  const drop = dropHeight(c);
  const land = 0.74;
  return {
    slots,
    reach: drop,
    frame(s, p) {
      if (p <= 0) return null;
      const q = clamp01((p - land) / (1 - land));
      const y = p < land ? drop * (1 - (p / land) ** 2) : 7 * 4 * q * (1 - q);
      return seen(moved(s, 0, y, 0), p / 0.16);
    },
  };
}

function orbit(c: KindContext): Motion {
  const motion = rain(c);
  const total = endOf(motion.slots);
  const base = c.look.pose;
  return { ...motion, camera: (t) => rotatedPose(base, 2 * Math.PI * (0.75 * (t / total) + 0.25 * smooth(t / total))), duration: total };
}

function steps(c: KindContext): Motion {
  const slots = [...c.slots].sort((a, b) => a.part.step - b.part.step || bottomUp(a, b));
  inGroups(slots, (s) => s.part.step, { length: 0.75, pause: 0.6, stagger: 0.07 });
  return {
    slots,
    reach: 80,
    frame(s, p) {
      if (p <= 0) return null;
      return seen(moved(s, 0, 64 * (1 - outCubic(p)), 0), smooth(p / 0.45));
    },
    label(t) {
      let step = 0;
      for (const s of slots) if (t >= s.start) step = Math.max(step, s.part.step);
      return step ? `Step ${step}` : '';
    },
  };
}

function exploded(c: KindContext): Motion {
  const flat = (s: Slot): number => Math.hypot(s.mid.x - c.centre.x, s.mid.z - c.centre.z);
  const slots = [...c.slots].sort((a, b) => layerOf(a, c.box.min.y) - layerOf(b, c.box.min.y) || flat(a) - flat(b));
  const levels = [...new Set(slots.map((s) => layerOf(s, c.box.min.y)))];
  const gap = THREE.MathUtils.clamp((c.height * 1.1) / Math.max(1, levels.length - 1), 10, 40);
  const away = new Map(slots.map((s) => {
    const rank = levels.indexOf(layerOf(s, c.box.min.y));
    return [s, new THREE.Vector3((s.mid.x - c.centre.x) * 0.85, rank * gap, (s.mid.z - c.centre.z) * 0.85)];
  }));
  const lift = slots.length > 1 ? SET_DOWN : 60;
  const open = 1.2;
  const shut = open + 0.6;
  inTurn(slots, 1.25, Math.max(2.5, budget(slots.length) * 0.75) * c.pace, shut);
  const shift = (s: Slot, t: number): THREE.Vector3 => {
    const o = away.get(s) as THREE.Vector3;
    const p = clamp01((t - s.start) / s.length);
    if (p <= 0) return new THREE.Vector3(o.x, o.y + lift, o.z).multiplyScalar(inOutCubic(clamp01(t / open)));
    const k = 1 - over(p);
    return new THREE.Vector3(o.x * k, o.y * k + lift * (1 - down(p)), o.z * k);
  };
  return {
    slots,
    reach: c.radius * 1.2 + c.height * 1.3 + 60,
    frame(s, _p, t) {
      const o = shift(s, t);
      return moved(s, o.x, o.y, o.z);
    },
    camera: heldInView(c.look.pose, (t) => slots.map((s) => s.box.clone().translate(shift(s, t))), 0, endOf(slots), c.look.aspect ?? 1.6),
    label: (t) => `${t < shut ? slots.length : slots.filter((s) => t >= s.start + s.length).length} / ${slots.length}`,
  };
}

function macro(c: KindContext): Motion {
  const { slots } = c;
  const n = slots.length;
  const first = 1;
  const pull = 1.6;
  const gap = n > 1 ? THREE.MathUtils.clamp((THREE.MathUtils.clamp(2 + n * 0.6, 4, 40) * c.pace - first - pull) / n, 0.02, 1) : 1;
  slots.forEach((s, i) => { s.start = first + i * gap; s.length = 0.8; });
  const last = endOf(slots);
  const base = c.look.pose;
  const target = new THREE.Vector3().fromArray(base.target);
  const back = new THREE.Vector3().fromArray(base.position).sub(target);
  const far = back.length();
  back.normalize();
  const width = Math.max(0.45, gap * 0.9);
  const built = new THREE.Box3();
  const ways = clearWays(slots, back);
  const upTo = slots.map((s) => built.union(s.box).clone());
  const size = slots.map((s) => Math.max(170, s.box.getSize(new THREE.Vector3()).length() * 2.6));
  const level = Math.abs(back.y) < 0.98 ? [0, 1, 0] : base.up;
  const near = (t: number): CameraPose => {
    const at = new THREE.Vector3();
    const way = new THREE.Vector3();
    let weight = 0;
    const shares: Array<[number, number]> = [];
    slots.forEach((s, i) => {
      const off = THREE.MathUtils.clamp(t, first, last) - s.start - 0.25;
      const w = Math.exp(-0.5 * (off / width) ** 2);
      at.addScaledVector(s.mid, w);
      if (w > 1e-4) shares.push([i, w]);
      weight += w;
      way.addScaledVector(ways[i] ?? back, Math.exp(-0.5 * (off / (width * 1.8)) ** 2));
    });
    if (weight < 1e-9) return base;
    at.divideScalar(weight);
    if (way.lengthSq() < 1e-6) way.copy(back);
    way.normalize();
    let close = 0;
    for (const [i, w] of shares) close += (w / weight) * Math.max(size[i] ?? 0, leaves(upTo[i] ?? built, at, way) + 90);
    return { ...base, up: level, target: at.toArray(), position: at.clone().addScaledVector(way, Math.min(far, Math.max(close, 170))).toArray() };
  };
  return {
    slots,
    reach: 80,
    duration: last + pull,
    frame: (s, p) => (p <= 0 ? null : seen(moved(s, 0, 46 * (1 - outCubic(p)), 0), smooth(p / 0.35))),
    camera: softened((t) => {
      if (t < first) return lerpPose(base, near(t), inOutCubic(clamp01(t / first)));
      if (t > last) return lerpPose(near(last), base, inOutCubic(clamp01((t - last) / pull)));
      return near(t);
    }, last + pull),
  };
}

function flipbook(c: KindContext): Motion {
  const { slots } = c;
  const pages = [...new Set(slots.map((s) => s.part.step))].sort((a, b) => a - b);
  const page = Math.min(1.3, 38 / Math.max(1, pages.length));
  const turn = Math.min(0.4, page * 0.45);
  const dim = 0.45;
  const back = 0.9;
  const close = pages.length * page;
  slots.forEach((s) => { s.group = pages.indexOf(s.part.step); s.start = s.group * page; s.length = turn; });
  const accent = c.look.accent;
  const single = pages.length < 2;
  return {
    slots,
    reach: 0,
    duration: close + back,
    frame(s, p, t) {
      if (p <= 0) return null;
      const st = resting(s);
      const come = smooth(p);
      const old = smooth((t - s.start - page) / turn);
      const full = smooth((t - close) / back);
      const lastPage = s.group === pages.length - 1;
      st.opacity = come * (lastPage || single ? 1 : 1 - (1 - dim) * old * (1 - full));
      const mark = come * (lastPage ? 1 - full : 1 - old);
      if (mark > 0 && !single) st.line = tint(accent, mark);
      return st;
    },
    label: (t) => (pages.length ? `Step ${pages[Math.min(pages.length - 1, Math.max(0, Math.floor(t / page)))]}` : ''),
  };
}

function layers(c: KindContext): Motion {
  const sweep = (s: Slot): number => s.mid.x + s.mid.z;
  const slots = [...c.slots].sort((a, b) => layerOf(a, c.box.min.y) - layerOf(b, c.box.min.y) || sweep(a) - sweep(b));
  inGroups(slots, (s) => layerOf(s, c.box.min.y), { length: 0.8, pause: 0.12, stagger: 0.06 });
  return {
    slots,
    reach: 40,
    frame(s, p) {
      if (p <= 0) return null;
      const rise = THREE.MathUtils.clamp(s.box.max.y - s.box.min.y, 8, 24);
      return seen(moved(s, 0, -rise * (1 - outCubic(p)), 0), smooth(p / 0.6));
    },
  };
}

function spiral(c: KindContext): Motion {
  const { slots } = c;
  inTurn(slots, 1.7, budget(slots.length) * c.pace);
  const far = c.radius * 1.5 + 120;
  const high = dropHeight(c) * 0.55;
  return {
    slots,
    reach: far + high,
    frame(s, p) {
      if (p <= 0) return null;
      const k = 1 - outCubic(clamp01(p / 0.8));
      const dx = s.mid.x - c.centre.x;
      const dz = s.mid.z - c.centre.z;
      const swing = k * Math.PI * 1.6;
      const r = Math.hypot(dx, dz) + k * far;
      const a = Math.atan2(dz, dx) + swing;
      const st = turned(s, s.mid, -swing, c.centre.x + Math.cos(a) * r - s.mid.x, k * high + SET_DOWN * (1 - down(p)), c.centre.z + Math.sin(a) * r - s.mid.z);
      return seen(st, smooth(p / 0.25));
    },
  };
}

function grow(c: KindContext): Motion {
  const slots = [...c.slots].sort(bottomUp);
  inTurn(slots, 0.8, budget(slots.length) * c.pace);
  const foot = new Map(slots.map((s) => [s, new THREE.Vector3(s.mid.x, s.box.min.y, s.mid.z)]));
  return { slots, reach: 0, frame: (s, p) => (p <= 0 ? null : seen(scaled(s, foot.get(s) ?? s.mid, outCubic(p)), p / 0.2)) };
}

function pop(c: KindContext): Motion {
  const { slots } = c;
  inTurn(slots, 0.42, budget(slots.length) * 0.7 * c.pace);
  return { slots, reach: 10, frame: (s, p) => (p <= 0 ? null : seen(scaled(s, s.mid, 0.25 + 0.75 * outBack(p)), p / 0.25)) };
}

function scatter(c: KindContext): Motion {
  const { slots } = c;
  const n = slots.length;
  const start = 0.5;
  inTurn(slots, 1.3, budget(n) * c.pace, start);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const side = slots.reduce((sum, s) => { const z = s.box.getSize(new THREE.Vector3()); return sum + Math.sqrt(Math.max(z.x * z.z, 100)); }, 0) / Math.max(n, 1);
  const inner = c.radius * 1.3 + side;
  const from = new Map(slots.map((s, i) => {
    const place = n - 1 - i;
    const a = place * golden;
    const r = Math.sqrt(inner * inner + ((place + 0.5) * (side * 1.35) ** 2) / Math.PI);
    return [s, { at: new THREE.Vector3(c.centre.x + Math.cos(a) * r, c.box.min.y + (s.mid.y - s.box.min.y), c.centre.z + Math.sin(a) * r), yaw: ((place * 37) % 360) * (Math.PI / 180) }];
  }));
  const shift = (s: Slot, p: number): THREE.Vector3 => {
    const f = from.get(s) as { at: THREE.Vector3 };
    const q = clamp01(p);
    const e = over(q);
    const rise = outCubic(clamp01(q / 0.5));
    const y = (f.at.y - s.mid.y) * (1 - rise) + SET_DOWN * rise * (1 - down(q)) + 60 * 4 * e * (1 - e);
    return new THREE.Vector3((f.at.x - s.mid.x) * (1 - e), y, (f.at.z - s.mid.z) * (1 - e));
  };
  return {
    slots,
    reach: Math.sqrt(inner * inner + (n * (side * 1.35) ** 2) / Math.PI) + 100,
    frame(s, p) {
      const o = shift(s, p);
      return turned(s, s.mid, (from.get(s)?.yaw ?? 0) * (1 - over(clamp01(p))), o.x, o.y, o.z);
    },
    camera: heldInView(c.look.pose, (t) => slots.map((s) => s.box.clone().translate(shift(s, (t - s.start) / s.length))), 0, endOf(slots), c.look.aspect ?? 1.6),
    label: arrived(slots),
  };
}

function wire(c: KindContext): Motion {
  const slots = [...c.slots].sort(bottomUp);
  const draw = 1.3;
  const floor = c.box.min.y;
  inTurn(slots, 0.9, budget(slots.length) * 0.8 * c.pace, draw + 0.5);
  const accent = light(c.look.background) ? c.look.accent.clone().multiplyScalar(0.45) : c.look.accent;
  return {
    slots,
    reach: 0,
    frame(s, p, t) {
      const st = resting(s);
      const drawn = smooth((t - (draw * 0.65 * (s.box.min.y - floor)) / c.height) / (draw * 0.35));
      st.opacity = smooth(p);
      st.line = tint(accent, 1 - smooth((p - 0.4) / 0.6));
      const edges = drawn * (1 - smooth((p - 0.4) / 0.6));
      if (edges > 0) st.outline = tint(accent, edges);
      return st;
    },
  };
}

function colours(c: KindContext): Motion {
  const count = new Map<number, number>();
  for (const s of c.slots) count.set(s.part.colour, (count.get(s.part.colour) ?? 0) + 1);
  const order = [...count.keys()].sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0));
  const slots = [...c.slots].sort((a, b) => order.indexOf(a.part.colour) - order.indexOf(b.part.colour) || bottomUp(a, b));
  const long = budget(slots.length) * c.pace;
  const outline = outlineOn(c.look.background);
  inGroups(slots, (s) => order.indexOf(s.part.colour), { length: 0.9, pause: 0.45, stagger: 0.12, most: 40 });
  const scale = Math.max(1, (long * 0.6) / Math.max(endOf(slots), 0.1));
  for (const s of slots) s.start = 0.4 + s.start * scale;
  const covered = new Map(slots.map((s, i) => [s, slots.length > 1500 ? true : slots.slice(0, i).some((o) => standsOver(o, s))]));
  return {
    slots,
    reach: 120,
    frame(s, p, t) {
      const e = outCubic(clamp01(p));
      let st: PlayState;
      if (covered.get(s)) {
        const dx = s.mid.x - c.centre.x;
        const dz = s.mid.z - c.centre.z;
        const r = Math.hypot(dx, dz);
        const x = r > 4 ? dx / r : 0;
        const z = r > 4 ? dz / r : 1;
        st = moved(s, x * 70 * (1 - e), 0, z * 70 * (1 - e));
      } else st = moved(s, 0, 70 * (1 - e), 0);
      st.opacity = smooth(p / 0.5);
      const waits = smooth(t / 0.4) * (1 - smooth((p - 0.3) / 0.6));
      if (waits > 0) st.outline = tint(outline, 0.4 * waits);
      return st;
    },
  };
}

function rewind(c: KindContext): Motion {
  const slots = liftOrder(c.slots);
  const n = slots.length;
  const all = c.look.chained === true;
  const going = n > 1 && !all ? slots.slice(0, -1) : slots;
  const stays = n > 1 && !all ? slots[n - 1] : null;
  inTurn(going, 0.95, budget(n) * c.pace, all ? 0.1 : 0.8);
  if (stays) { stays.start = endOf(going); stays.length = 0.2; }
  const drop = dropHeight(c) * 0.8;
  return {
    slots,
    reach: drop,
    frame(s, p) {
      if (s === stays) return resting(s);
      if (n === 1 && !all) return moved(s, 0, 60 * Math.sin(Math.PI * smooth(p)), 0);
      if (p >= 1 - 1e-6) return null;
      const e = p <= 0 ? 0 : inCubic(p) * 0.75 + 0.25 * p * p;
      return seen(moved(s, 0, drop * e, 0), 1 - smooth((p - 0.45) / 0.55));
    },
    label: (t) => `${n === 1 && !all ? 1 : slots.filter((s) => s === stays || t < s.start + s.length).length} / ${n}`,
  };
}

function slide(c: KindContext): Motion {
  const { slots } = c;
  inTurn(slots, 1.2, budget(slots.length) * c.pace);
  const pose = c.look.pose;
  const right = new THREE.Vector3().fromArray(pose.target).sub(new THREE.Vector3().fromArray(pose.position)).cross(new THREE.Vector3().fromArray(pose.up)).setY(0);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const far = c.radius * 2 + 160;
  return {
    slots,
    reach: far + 80,
    frame(s, p) {
      if (p <= 0) return null;
      const k = 1 - outCubic(clamp01(p / 0.72));
      const y = SET_DOWN * (1 - down(p));
      return seen(moved(s, -right.x * far * k, y, -right.z * far * k), smooth(p / 0.22));
    },
  };
}

export const KIND_MOTIONS: Record<PlayKind, (c: KindContext) => Motion> = {
  rain, steps, exploded, macro, flipbook, layers, spiral, grow, scatter, wire, orbit, colours, rewind, slide, pop,
};

export function kindContext(slots: Slot[], look: PlayLook, pace = 1): KindContext {
  const box = look.box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-80, 0, -80), new THREE.Vector3(80, 80, 80)) : look.box;
  const size = box.getSize(new THREE.Vector3());
  return { slots, look, box, centre: box.getCenter(new THREE.Vector3()), radius: Math.max(size.x, size.z, 80) / 2, height: Math.max(size.y, 24), pace };
}
