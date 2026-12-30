import * as THREE from 'three';
import type { Animation, CameraPath, Clip, ClipScope, CustomType, Recipe } from './anim-types';
import type { CameraPose } from './camera';
import { makeTrack, type Arrival, type CameraTrack, type TrackView } from './camera-track';
import { glide } from './ease';
import type { PlayPart, PlayState } from './model-scene';
import { movementPlan } from './movement';
import { makePlan, PLAY_KINDS, type PlanMaker, type PlayArrival, type PlayingClip, type PlayKind, type PlayLook, type PlayPlan } from './play';
import { clamp01, lerpPose, smooth } from './play-tools';
import { makeRecipePlan } from './recipe';

/** Everything the clips and camera moves of an animation name. */
export interface SequenceSources { types: CustomType[]; paths: CameraPath[]; views: TrackView[] }

/** An animation with all it needs to be drawn, as `anim.get` answers it. */
export interface Sequence extends SequenceSources { animation: Animation }

/** Where a clip lies in its animation, in seconds: from its join, through its delay to `move`, its movement of `play` seconds, and its hold to `end`. */
export interface ClipTime { id: string; start: number; move: number; play: number; end: number }

export const STILL_SECONDS = 3;
const PLAY_LEAST = 0.05;
const ARRIVAL_BIN = 0.25;
const SEEN = 0.01;
const OUT_OF_FREE = 0.6;

/** The one rule for where clips lie: each begins where the ones before it end, or earlier by the seconds of its join. */
export function clipTimes(clips: Clip[], own: (clip: Clip) => number): ClipTime[] {
  let end = 0;
  return clips.map((c, i) => {
    const play = Math.max(PLAY_LEAST, (c.length ?? own(c)) / (c.speed || 1));
    const start = end - joinOf(c, i, end);
    const move = start + c.delay;
    const stop = move + play + c.hold;
    end = Math.max(end, stop);
    return { id: c.id, start, move, play, end: stop };
  });
}

function joinOf(c: Clip, i: number, end: number): number {
  return i > 0 && c.join.how !== 'cut' ? Math.max(0, Math.min(c.join.seconds, end)) : 0;
}

export function inScope(scope: ClipScope, p: PlayPart): boolean {
  if (scope.what === 'steps') return !scope.steps || (p.step >= scope.steps[0] && p.step <= scope.steps[1]);
  if (scope.what === 'colours') return scope.colours?.includes(p.colour) ?? false;
  if (scope.what === 'parts') return scope.parts?.includes(p.id) ?? false;
  return true;
}

function standing(parts: PlayPart[]): PlayPlan {
  const states = new Map<string, PlayState | null>(parts.map((p) => [p.key, { matrix: p.world.clone(), opacity: 1 }]));
  return { kind: 'still', duration: STILL_SECONDS, count: parts.length, at: () => states, camera: () => null, label: () => `${parts.length} / ${parts.length}` };
}

/** Plans kept from one version of an animation to the next, so that an edit only works out the clips it changed. */
export class PlanStore {
  private kept = new Map<string, Made>();
  private used = new Map<string, Made>();
  private parts: PlayPart[] = [];

  /** Starts a new version; keeps nothing when the model or the look changed. */
  begin(parts: PlayPart[], fresh: boolean): void {
    if (fresh || !sameParts(parts, this.parts)) this.kept = new Map();
    this.parts = parts;
    this.used = new Map();
  }

  end(): void {
    this.kept = this.used;
  }

  take(key: string, make: () => PlayPlan): Made {
    let k = key;
    while (this.used.has(k)) k += '+';
    const made = this.kept.get(k) ?? { plan: make(), local: NaN, states: null };
    this.used.set(k, made);
    return made;
  }
}

export function sameParts(a: PlayPart[], b: PlayPart[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((p, i) => {
    const o = b[i];
    return o !== undefined && p.key === o.key && p.id === o.id && p.colour === o.colour && p.step === o.step && p.order === o.order && p.world.equals(o.world) && p.box.equals(o.box);
  });
}

interface Made { plan: PlayPlan; local: number; states: Map<string, PlayState | null> | null }

interface Stage extends ClipTime {
  clip: Clip;
  made: Made;
  /** Seconds after `move` in which the parts it shares with the clips before it pass over. */
  passing: number;
  /** The parts that fade out and in again; those that stand when the clip begins need not. */
  through: Set<string>;
}

const isKind = (type: string): type is PlayKind => (PLAY_KINDS as readonly string[]).includes(type);

function planOf(clip: Clip, recipe: Recipe | null, parts: PlayPart[], look: PlayLook): PlayPlan {
  if (recipe) return makeRecipePlan(recipe, parts, look, clip.length);
  if (isKind(clip.type)) return makePlan(clip.type, parts, look, clip.length);
  const plan = standing(parts);
  return clip.length ? { ...plan, duration: clip.length } : plan;
}

type Rgba = [number, number, number, number];
interface Mix { state: PlayState; face: Rgba; line: Rgba; outline: Rgba }

const newMix = (): Mix => ({ state: { matrix: new THREE.Matrix4() }, face: [0, 0, 0, 0], line: [0, 0, 0, 0], outline: [0, 0, 0, 0] });

function alike(a: THREE.Matrix4, b: THREE.Matrix4): boolean {
  for (let i = 0; i < 16; i++) if (Math.abs((a.elements[i] ?? 0) - (b.elements[i] ?? 0)) > 1e-3) return false;
  return true;
}

function tinted(out: Rgba, a: PlayState['line'], b: PlayState['line'], k: number): Rgba | undefined {
  if (!a && !b) return undefined;
  const from = a ?? b;
  const to = b ?? a;
  for (let i = 0; i < 3; i++) out[i] = (from?.[i] ?? 0) * (1 - k) + (to?.[i] ?? 0) * k;
  out[3] = (a?.[3] ?? 0) * (1 - k) + (b?.[3] ?? 0) * k;
  return out;
}

/** One part on its way from the state `a` of a clip to the state `b` of the next: `through` nothing, or straight from the one to the other. */
function passed(m: Mix, a: PlayState | null, b: PlayState | null, k: number, through: boolean): PlayState | null {
  if (!a && !b) return null;
  const st = m.state;
  const e = through ? (k < 0.5 ? 0 : 1) : smooth(k);
  const before = (a?.opacity ?? (a ? 1 : 0)) * (through ? 1 - smooth(k * 2) : 1 - e);
  const after = (b?.opacity ?? (b ? 1 : 0)) * (through ? smooth(k * 2 - 1) : e);
  st.opacity = before + after;
  const share = !a ? 1 : !b ? 0 : st.opacity > 1e-6 ? after / st.opacity : e;
  const from = (a ?? b)?.matrix.elements ?? [];
  const to = (b ?? a)?.matrix.elements ?? [];
  for (let i = 0; i < 16; i++) st.matrix.elements[i] = (from[i] ?? 0) * (1 - share) + (to[i] ?? 0) * share;
  st.face = tinted(m.face, a?.face, b?.face, e);
  st.line = tinted(m.line, a?.line, b?.line, e);
  st.outline = tinted(m.outline, a?.outline, b?.outline, smooth(k));
  return st;
}

/** The arrivals of the whole animation, those that come almost together as one. */
function arrivalsOf(stages: Stage[]): Arrival[] {
  const all: Array<{ at: number; point: THREE.Vector3 }> = [];
  for (const s of stages) {
    const length = s.made.plan.duration;
    const k = s.play / length;
    for (const a of s.made.plan.arrivals?.() ?? ([] as PlayArrival[])) all.push({ at: s.move + (s.clip.reverse ? length - a.end : a.at) * k, point: a.point });
  }
  all.sort((a, b) => a.at - b.at);
  const out: Arrival[] = [];
  let n = 0;
  for (const a of all) {
    const last = out[out.length - 1];
    if (last && a.at - last.at < ARRIVAL_BIN) {
      n++;
      for (let i = 0; i < 3; i++) last.point[i] = (last.point[i] ?? 0) + (a.point.getComponent(i) - (last.point[i] ?? 0)) / n;
    } else {
      out.push({ at: a.at, point: a.point.toArray() });
      n = 1;
    }
  }
  return out;
}

/** An animation as one plan: every part's state and the camera as functions of the time alone. */
export function makeSequence(animation: Animation, parts: PlayPart[], look: PlayLook, sources: SequenceSources, store = new PlanStore(), fresh = true): PlayPlan & { clips: ClipTime[] } {
  store.begin(parts, fresh);
  const chained: PlayLook = { ...look, chained: true };
  const scoped = animation.clips.map((c) => parts.filter((p) => inScope(c.scope, p)));
  const made = animation.clips.map((c, i) => {
    const recipe = c.type.startsWith('custom:') ? sources.types.find((t) => t.id === c.type.slice(7))?.recipe ?? null : null;
    return store.take(JSON.stringify([c.type, recipe, c.scope, c.length]), () => planOf(c, recipe, scoped[i] ?? [], chained));
  });
  store.end();
  const times = clipTimes(animation.clips, (c) => made[animation.clips.indexOf(c)]?.plan.duration ?? STILL_SECONDS);
  const stages = times.map((t, i): Stage => {
    const clip = animation.clips[i] as Clip;
    const stage: Stage = { ...t, clip, made: made[i] as Made, passing: joinOf(clip, i, Infinity), through: new Set() };
    if (stage.passing && clip.join.how === 'fade') {
      const first = stage.made.plan.at(clip.reverse ? stage.made.plan.duration : 0);
      stage.made.local = NaN;
      for (const p of scoped[i] ?? []) {
        const st = first.get(p.key);
        if (!st || (st.opacity ?? 1) < 1 || !alike(st.matrix, p.world)) stage.through.add(p.key);
      }
    }
    return stage;
  });
  const owners = new Map<string, Stage[]>(parts.map((p) => [p.key, []]));
  scoped.forEach((list, i) => { for (const p of list) owners.get(p.key)?.push(stages[i] as Stage); });

  const box = look.box;
  const track = makeTrack(animation.camera, { paths: sources.paths, views: sources.views, arrivals: arrivalsOf(stages) }, { pose: look.pose, box, aspect: look.aspect ?? 1.6 });
  const clipEnd = stages.reduce((n, s) => Math.max(n, s.end), 0);
  const moving = movementPlan(animation.moves, parts);
  const duration = Math.max(PLAY_LEAST, clipEnd, moving?.end ?? 0, ...animation.camera.map((m) => m.start + m.length));

  const localOf = (s: Stage, t: number): number => {
    const k = clamp01((t - s.move) / s.play);
    return (s.clip.reverse ? 1 - k : k) * s.made.plan.duration;
  };
  const stateIn = (s: Stage, t: number, key: string): PlayState | null => {
    const local = localOf(s, t);
    if (s.made.local !== local || !s.made.states) {
      s.made.states = s.made.plan.at(local);
      s.made.local = local;
    }
    return s.made.states.get(key) ?? null;
  };

  const states = new Map<string, PlayState | null>();
  const rest = new Map<string, PlayState>();
  for (const p of parts) if (!owners.get(p.key)?.length) rest.set(p.key, { matrix: p.world.clone() });
  const mixes = new Map<string, Mix>();
  let there = 0;
  let shownAt = NaN;

  const stateOf = (key: string, list: Stage[], t: number): PlayState | null => {
    let last = -1;
    while (last + 1 < list.length && (list[last + 1] as Stage).move <= t) last++;
    if (last <= 0) return stateIn(list[Math.max(0, last)] as Stage, t, key);
    let first = last;
    while (first > 0 && t < (list[first] as Stage).move + (list[first] as Stage).passing) first--;
    let st = stateIn(list[first] as Stage, t, key);
    if (first === last) return st;
    const mix = mixes.get(key) ?? newMix();
    mixes.set(key, mix);
    for (let i = first + 1; i <= last; i++) {
      const s = list[i] as Stage;
      st = passed(mix, st, stateIn(s, t, key), (t - s.move) / s.passing, s.through.has(key));
    }
    return st;
  };

  const at = (t: number): Map<string, PlayState | null> => {
    there = 0;
    shownAt = t;
    for (const [key, list] of owners) {
      const st = list.length ? stateOf(key, list, t) : rest.get(key) ?? null;
      if (st && (st.opacity ?? 1) > SEEN) there++;
      states.set(key, st);
    }
    return moving ? moving.apply(t, states) : states;
  };

  const directed = stages.filter((s) => s.made.plan.camera(0) !== null);
  const ownPose = (s: Stage, t: number): CameraPose | null => s.made.plan.camera(localOf(s, t));
  /** The camera a clip's own type brings: while it plays, and between two such clips the one passes into the other. */
  const clipCamera = (t: number): CameraPose | null => {
    let i = directed.length - 1;
    while (i >= 0 && (directed[i] as Stage).move > t) i--;
    const s = directed[i];
    if (!s || t > s.end) return null;
    const pose = ownPose(s, t);
    const before = directed[i - 1];
    if (!pose || !before || !s.passing || t >= s.move + s.passing) return pose;
    const old = ownPose(before, t);
    return old ? lerpPose(old, pose, glide((t - s.move) / s.passing)) : pose;
  };

  const camera = (t: number): CameraPose | null => {
    const driven = track.at(t);
    if (!directed.length) return driven;
    const own = clipCamera(t);
    if (!driven || !own) return driven ?? own;
    const item = track.item(t);
    if (!item) return driven;
    const share = (t - item.start) / Math.max(item.blend, OUT_OF_FREE);
    if (item.source.kind === 'free') return lerpPose(driven, own, glide(share));
    const free = freeBefore(track, item.start);
    return free && share < 1 ? lerpPose(own, driven, glide(share)) : driven;
  };

  const playing = (t: number): Stage | null => {
    let found: Stage | null = null;
    for (const s of stages) if (s.start <= t && (!found || t < s.end || found.end <= t)) found = s;
    return found;
  };
  const reach = box.clone();
  if (moving) reach.union(moving.reach);
  for (const s of stages) if (s.made.plan.reach) reach.union(s.made.plan.reach);

  return {
    kind: 'animation',
    duration,
    count: parts.length,
    clips: times,
    startHold: 0,
    reach,
    at,
    camera,
    label(t) {
      const words = playing(t);
      const said = words ? words.made.plan.label(localOf(words, t)) : '';
      if (said && !/^\d+ \/ \d+$/.test(said)) return said;
      if (shownAt !== t) at(t);
      return `${there} / ${parts.length}`;
    },
    clip(t): PlayingClip | null {
      const s = playing(t);
      return s ? { id: s.id, time: t - s.move, length: s.play } : null;
    },
  };
}

const freeBefore = (track: CameraTrack, start: number): boolean => {
  const item = track.item(start - 1e-6);
  return !item || item.source.kind === 'free';
};

/** A saved animation as something a player can play. */
export const sequenceMaker = (seq: Sequence): PlanMaker => (parts, look) => makeSequence(seq.animation, parts, look, seq);

const PREVIEW_MOST = 8;
export const PREVIEW_HOLD = 0.7;

/** One round of a type on its own, short enough to watch again and again. */
export const previewMaker = (recipe: Recipe, reverse: boolean): PlanMaker => (parts, look) => {
  const type: CustomType = { id: 'preview', name: '', description: '', builtIn: false, recipe };
  const clip: Clip = { id: 'preview', type: 'custom:preview', scope: { what: 'all' }, length: null, speed: 1, reverse, delay: reverse ? 0.5 : 0, hold: 0, join: { how: 'cut', seconds: 0 } };
  const shown = (length: number | null): PlayPlan => makeSequence({ id: 'preview', name: '', clips: [{ ...clip, length }], camera: [], loop: true, endHold: PREVIEW_HOLD }, parts, look, { types: [type], paths: [], views: [] });
  const own = shown(null);
  return { ...(own.duration > PREVIEW_MOST ? shown(PREVIEW_MOST) : own), kind: 'preview' };
};
