import * as THREE from 'three';
import type { Recipe } from './anim-types';
import type { PlayPart, PlayState } from './model-scene';
import type { PlayArrival, PlayLook, PlayPlan } from './play';
import { bottomUp, clamp01, EASING, inBuildOrder, layerOf, slotOf, smooth, UP, type Slot } from './play-tools';

const OWN_MOST = 40;
const SET_DOWN = 24;
const GHOST = 0.45;
const DARK_LINE = new THREE.Color('#26303d');
const LIGHT_LINE = new THREE.Color('#c9d2de');
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const rad = THREE.MathUtils.degToRad;

type Rgba = [number, number, number, number];

/** What one part does, worked out once: `local` is its place seen from its own middle. */
interface Mover {
  slot: Slot;
  local: THREE.Matrix4;
  half: THREE.Vector3;
  start: number;
  group: number;
  /** Outward, away from the model's middle, flat. */
  away: THREE.Vector3;
  spread: THREE.Vector3;
  axis: THREE.Vector3;
  line: Rgba;
  outline: Rgba;
  landed: boolean;
}

const quat = new THREE.Quaternion();
const yaw = new THREE.Quaternion();
const place = new THREE.Vector3();
const size = new THREE.Vector3();
const turn = new THREE.Matrix4();

/** The same number from 0 to 1 for the same part of the same model every time. */
export function seeded(n: number, salt: number): number {
  let h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Right and toward the viewer on the ground, or the model's own right and front. */
function axesOf(space: Recipe['from']['space'], look: PlayLook): { right: THREE.Vector3; toward: THREE.Vector3 } {
  const right = new THREE.Vector3(1, 0, 0);
  if (space === 'view') {
    const p = look.pose;
    const seen = new THREE.Vector3().fromArray(p.target).sub(new THREE.Vector3().fromArray(p.position)).cross(new THREE.Vector3().fromArray(p.up)).setY(0);
    if (seen.lengthSq() > 1e-6) right.copy(seen).normalize();
  }
  return { right, toward: new THREE.Vector3().crossVectors(right, UP).normalize() };
}

function ranked(recipe: Recipe, slots: Slot[], centre: THREE.Vector3, floor: number, right: THREE.Vector3, toward: THREE.Vector3): Slot[] {
  const build = new Map(slots.map((s, i) => [s, i]));
  const by = (value: (s: Slot) => number): Slot[] => {
    const of = new Map(slots.map((s) => [s, value(s)]));
    return [...slots].sort((a, b) => (of.get(a) ?? 0) - (of.get(b) ?? 0) || (build.get(a) ?? 0) - (build.get(b) ?? 0));
  };
  switch (recipe.order) {
    case 'bottom-up': return [...slots].sort(bottomUp);
    case 'top-down': return by((s) => -Math.round((s.box.max.y - floor) / 8));
    case 'inside-out': return by((s) => s.mid.distanceTo(centre));
    case 'outside-in': return by((s) => -s.mid.distanceTo(centre));
    case 'left-right': return by((s) => Math.round(s.mid.dot(right)));
    case 'front-back': return by((s) => -Math.round(s.mid.dot(toward)));
    case 'random': return by((s) => seeded(build.get(s) ?? 0, 7));
    case 'colour': {
      const count = new Map<number, number>();
      for (const s of slots) count.set(s.part.colour, (count.get(s.part.colour) ?? 0) + 1);
      const order = [...count.keys()].sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0));
      return [...slots].sort((a, b) => order.indexOf(a.part.colour) - order.indexOf(b.part.colour) || bottomUp(a, b));
    }
    default: return slots;
  }
}

const OWN_WAY = ['build', 'bottom-up', 'top-down'];
const BASE_SHARE = 0.4;

/** A plate that lies under a good part of the model comes first in the orders that would else push it through parts already there. */
function baseFirst(recipe: Recipe, order: Slot[], box: THREE.Box3): Slot[] {
  if (recipe.group !== 'part' || OWN_WAY.includes(recipe.order)) return order;
  const area = (b: THREE.Box3): number => (b.max.x - b.min.x) * (b.max.z - b.min.z);
  const base = (s: Slot): boolean => s.box.min.y - box.min.y < 1 && area(s.box) > BASE_SHARE * area(box);
  return [...order.filter(base), ...order.filter((s) => !base(s))];
}

/** The group each slot is in, counted from 0 in the order the groups come. */
function grouped(recipe: Recipe, order: Slot[], floor: number): number {
  const key = (s: Slot, i: number): number => (recipe.group === 'step' ? s.part.step : recipe.group === 'layer' ? layerOf(s, floor) : recipe.group === 'colour' ? s.part.colour : i);
  const seen = new Map<number, number>();
  order.forEach((s, i) => {
    const k = key(s, i);
    if (!seen.has(k)) seen.set(k, seen.size);
    s.group = seen.get(k) ?? 0;
  });
  return seen.size;
}

interface Pace { each: number; gap: number; tail: number; duration: number }

/** The recipe's own pace, or as near to it as the seconds asked allow: overlapping parts keep their own time and come closer together, parts that wait for each other go faster. */
function paceOf(recipe: Recipe, groups: number, seconds: number | null): Pace {
  const gap = recipe.each * (1 - recipe.overlap) + recipe.pause;
  const natural = recipe.each + (groups - 1) * gap;
  const wish = Math.max(recipe.edges === 'accent' ? 0.35 : 0, recipe.dim > 0 && groups > 1 ? 0.7 : 0);
  const total = seconds ?? Math.min(natural + wish, OWN_MOST);
  const tail = Math.min(wish, total * 0.2);
  const move = Math.max(0.05, total - tail);
  if (groups < 2) return { each: move, gap: 0, tail, duration: total };
  const k = move / natural;
  const each = Math.min(recipe.each * k ** (1 - recipe.overlap), Math.max(recipe.each * k, move * 0.5));
  return { each, gap: (move - each) / (groups - 1), tail, duration: total };
}

/** A recipe as a plan: a pure function of time, with nothing made per part per frame. */
export function makeRecipePlan(recipe: Recipe, parts: PlayPart[], look: PlayLook, seconds: number | null = null): PlayPlan {
  const slots = inBuildOrder(parts).map(slotOf);
  const box = look.box;
  const centre = box.getCenter(new THREE.Vector3());
  const floor = box.min.y;
  const { right, toward } = axesOf(recipe.from.space, look);
  const order = baseFirst(recipe, ranked(recipe, slots, centre, floor, right, toward), box);
  const groups = Math.max(1, grouped(recipe, order, floor));
  const pace = paceOf(recipe, groups, seconds);
  const from = new THREE.Vector3().addScaledVector(right, recipe.from.across).addScaledVector(toward, recipe.from.toward);
  const flat = from.length();
  const up = recipe.from.up;
  const swing = recipe.spiral * Math.PI * 2;
  const spin = rad(recipe.spin);
  const tip = rad(recipe.tip);
  const sideways = flat + Math.abs(recipe.outward) + recipe.scatter;
  const lift = up >= 0 && sideways > 40 ? Math.min(SET_DOWN, sideways * 0.2) : 0;
  const still = !sideways && !up && !swing && !spin && !tip && recipe.size === 1;
  const ease = EASING[recipe.ease];
  const lum = look.background.r * 0.2126 + look.background.g * 0.7152 + look.background.b * 0.0722;
  const ink = lum > 0.18 ? DARK_LINE : LIGHT_LINE;
  const accent = lum > 0.18 ? look.accent.clone().multiplyScalar(0.55) : look.accent;

  const ids = new Map(slots.map((s, i) => [s, i]));
  const movers: Mover[] = order.map((s, i) => {
    const away = new THREE.Vector3(s.mid.x - centre.x, 0, s.mid.z - centre.z);
    if (away.length() < 6) away.set(Math.cos(i * GOLDEN), 0, Math.sin(i * GOLDEN));
    away.normalize();
    const id = ids.get(s) ?? 0;
    const angle = seeded(id, 1) * Math.PI * 2;
    const far = recipe.scatter * Math.sqrt(0.15 + 0.85 * seeded(id, 2));
    const spread = new THREE.Vector3(Math.cos(angle) * far, recipe.scatter * 0.3 * seeded(id, 3), Math.sin(angle) * far);
    const side = flat > 1 ? from : recipe.outward ? away : spread;
    const axis = side.lengthSq() > 1e-6 ? new THREE.Vector3().crossVectors(UP, side).normalize() : right.clone();
    if (recipe.scatter && recipe.spin) axis.applyAxisAngle(UP, (seeded(id, 4) - 0.5) * Math.PI);
    return {
      slot: s, local: new THREE.Matrix4().makeTranslation(-s.mid.x, -s.mid.y, -s.mid.z).multiply(s.part.world), half: s.box.getSize(new THREE.Vector3()).multiplyScalar(0.5),
      start: s.group * pace.gap, group: s.group, away, spread, axis, line: [accent.r, accent.g, accent.b, 0], outline: [ink.r, ink.g, ink.b, 0], landed: false,
    };
  });

  const move = (m: Mover, p: number): void => {
    const s = m.slot;
    const k = 1 - ease(p);
    const h = lift ? 1 - ease(Math.min(1, p / 0.8)) : k;
    const grown = Math.max(0.001, recipe.size + (1 - recipe.size) * ease(p));
    let x = s.mid.x + m.away.x * recipe.outward * h;
    let z = s.mid.z + m.away.z * recipe.outward * h;
    if (swing) {
      const c = Math.cos(swing * h);
      const d = Math.sin(swing * h);
      const dx = x - centre.x;
      const dz = z - centre.z;
      x = centre.x + dx * c - dz * d;
      z = centre.z + dx * d + dz * c;
    }
    quat.setFromAxisAngle(m.axis, tip * h).premultiply(yaw.setFromAxisAngle(UP, spin * h - swing * h));
    place.set(x + (from.x + m.spread.x) * h, s.mid.y + up * (up > 0 ? Math.abs(k) : k) + m.spread.y * Math.abs(h) + (lift ? lift * (1 - smooth((p - 0.72) / 0.28)) : 0), z + (from.z + m.spread.z) * h);
    if (up >= 0) {
      turn.makeRotationFromQuaternion(quat);
      const e = turn.elements;
      const low = place.y - grown * (Math.abs(e[1] ?? 0) * m.half.x + Math.abs(e[5] ?? 1) * m.half.y + Math.abs(e[9] ?? 0) * m.half.z);
      if (low < floor) place.y += floor - low;
    }
    s.matrix.compose(place, quat, size.setScalar(grown)).multiply(m.local);
  };

  const last = pace.duration - pace.tail;
  const states = new Map<string, PlayState | null>();

  const frame = (m: Mover, t: number): PlayState | null => {
    const s = m.slot;
    const st = s.state;
    const p = pace.each > 0 ? (t - m.start) / pace.each : 1;
    const begun = p > 0;
    if (!begun && !recipe.ghost) return null;
    st.line = undefined;
    st.outline = undefined;
    if (recipe.ghost && p < 0.8) {
      m.outline[3] = GHOST * smooth(t / 0.4) * (1 - smooth(p / 0.8));
      if (m.outline[3] > 0) st.outline = m.outline;
    }
    if (!begun) {
      if (!st.outline) return null;
      st.opacity = 0;
      return st;
    }
    if (p < 1 - 1e-6) {
      move(m, p);
      m.landed = false;
      const seen = recipe.opacity + (1 - recipe.opacity) * smooth(still ? p : p / 0.55);
      st.opacity = seen * smooth(p / 0.12);
    } else {
      if (!m.landed) s.matrix.copy(s.part.world);
      m.landed = true;
      st.opacity = 1;
    }
    if (recipe.edges === 'accent') {
      m.line[3] = 1 - smooth((t - m.start - pace.each) / Math.max(0.05, pace.tail));
      if (m.line[3] > 0) st.line = m.line;
    }
    if (recipe.dim > 0 && m.group < groups - 1) {
      const old = smooth((t - m.start - pace.gap) / Math.max(0.1, Math.min(0.4, pace.gap)));
      st.opacity = clamp01(st.opacity * (1 - recipe.dim * old * (1 - smooth((t - last) / Math.max(0.05, pace.tail)))));
    }
    return st;
  };

  let arrivals: PlayArrival[] | null = null;
  return {
    kind: 'custom',
    duration: pace.duration,
    count: parts.length,
    reach: box.clone().expandByScalar(flat + Math.abs(up) + Math.abs(recipe.outward) + recipe.scatter * 1.3 + (swing ? Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 : 0) + (tip || spin ? 60 : 30)),
    at(t) {
      for (const m of movers) states.set(m.slot.part.key, frame(m, t));
      return states;
    },
    camera: () => null,
    label(t) {
      let there = 0;
      let step = 0;
      for (const m of movers) {
        if (t <= 0 || t < m.start) continue;
        there++;
        step = Math.max(step, m.slot.part.step);
      }
      return recipe.group === 'step' ? (step ? `Step ${step}` : '') : `${there} / ${movers.length}`;
    },
    arrivals: () => (arrivals ??= movers.map((m) => ({ at: m.start, end: m.start + pace.each, point: m.slot.mid }))),
  };
}
