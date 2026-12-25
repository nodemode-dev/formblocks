import { api } from '../../io/api';
import { live } from '../../io/live';
import type { Animation, AnimationPreset, CameraItem, CameraPath, CameraSource, Clip, CustomType, Recipe } from '../../view/anim-types';
import { END_HOLD } from '../../view/play';
import { AN } from '../anim-strings';
import { commands } from '../commands';
import { docStore } from '../doc-store';
import { noticeAction, noticeError } from '../notice';
import { runFor, undo } from '../run';
import { translated } from '../i18n';
import { fill } from '../strings';
import { guessLength, layoutOf, tenth, typeOf, type Layout } from './time';

export interface KindInfo { id: string; name: string; description: string; reverse: boolean; recipe: Recipe }
export interface SavedView { name: string; scene?: { position: number[]; target: number[]; up: number[] }; [key: string]: unknown }
export type Pick = { what: 'none' } | { what: 'clip'; id: string } | { what: 'camera'; id: string };
export type Change = 'list' | 'anim' | 'pick' | 'library' | 'doc';
type Held = Animation & { submodel?: string };

const SAVE_MS = 180;
const REFRESH_MS = 60;
export const STILL = 'still';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

let list: Held[] = [];
let anim: Held | null = null;
let picked: Pick = { what: 'none' };
let kinds: KindInfo[] = [];
let types: CustomType[] = [];
let guests: CustomType[] = [];
let presets: AnimationPreset[] = [];
let paths: CameraPath[] = [];
let views: SavedView[] = [];
let normal: Recipe | null = null;
let loaded = false;
let asked = false;
const openOf = new Map<string, string>();
const watchers = new Set<(what: Change) => void>();
let measure: ((clip: Clip) => number | null) | null = null;

export const studio = {
  get loaded(): boolean { return loaded; },
  get list(): Animation[] { return list; },
  get anim(): Animation | null { return anim; },
  get pick(): Pick { return picked; },
  get kinds(): KindInfo[] { return kinds; },
  get types(): CustomType[] { return types; },
  get guests(): CustomType[] { return guests; },
  get presets(): AnimationPreset[] { return presets; },
  get paths(): CameraPath[] { return paths; },
  get views(): SavedView[] { return views; },
  get normal(): Recipe | null { return normal; },
};

export function onStudio(fn: (what: Change) => void): () => void {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}
function tell(...what: Change[]): void {
  for (const w of what) for (const fn of watchers) {
    try { fn(w); } catch (err) { console.error(err); }
  }
}

const homeOf = (a: Held | null): ReturnType<typeof docStore.editing> => (a?.submodel ? docStore.byName(a.submodel) : undefined) ?? docStore.editing();
export const stepCount = (): number => Math.max(1, homeOf(anim)?.steps.length ?? 1);
export const allParts = (): string[] => docStore.placementsOf(homeOf(anim)).map((p) => p.id);
export const hasParts = (): boolean => docStore.placementsOf(docStore.editing()).length > 0;

export function partsOf(clip: Clip): string[] {
  const { what, steps, colours, parts } = clip.scope;
  const all = docStore.placementsOf(homeOf(anim));
  if (what === 'steps' && steps) return all.filter((p) => (p.step ?? 1) >= steps[0] && (p.step ?? 1) <= steps[1]).map((p) => p.id);
  if (what === 'colours') return all.filter((p) => colours?.includes(p.colour)).map((p) => p.id);
  if (what === 'parts') { const held = new Set(parts); return all.filter((p) => held.has(p.id)).map((p) => p.id); }
  return all.map((p) => p.id);
}

export function recipeOf(type: string): Recipe | null {
  return typeOf([...types, ...guests], type)?.recipe ?? kinds.find((k) => k.id === type)?.recipe ?? null;
}
export function nameOf(type: string): string {
  if (type === STILL) return AN.library.still;
  return typeOf([...types, ...guests], type)?.name ?? kinds.find((k) => k.id === type)?.name ?? type.replace(/^custom:/, '');
}
export function isMine(type: string): boolean {
  const t = typeOf(types, type);
  return !!t && !t.builtIn;
}

export function bindMeasure(fn: (clip: Clip) => number | null): void { measure = fn; }

export function ownLength(clip: Clip): number {
  const found = measure?.(clip) ?? null;
  if (found !== null) return found;
  const recipe = recipeOf(clip.type);
  const ids = partsOf(clip);
  const at = ids.map((id) => docStore.placements.get(id));
  const count = (of: (p: NonNullable<typeof at[number]>) => unknown): number => new Set(at.map((p) => (p ? of(p) : null))).size;
  return tenth(guessLength(recipe, ids.length, { part: ids.length, step: count((p) => p.step), layer: count((p) => p.position[1]), colour: count((p) => p.colour) }));
}

export const layout = (): Layout => (anim ? layoutOf(anim, ownLength) : { clips: [], clipEnd: 0, content: 0, total: 0 });
export const clipOf = (id: string): Clip | undefined => anim?.clips.find((c) => c.id === id);
export const moveOf = (id: string): CameraItem | undefined => anim?.camera.find((m) => m.id === id);

let dirty = false;
let saving: Promise<void> | null = null;
let timer = 0;

async function save(): Promise<void> {
  while (dirty && anim) {
    dirty = false;
    const held = anim;
    if (!held.clips.length) return;
    const sent: Partial<Held> = clone(held);
    if (!held.id) delete sent.id;
    try {
      const got = (await api.run('anim.save', { animation: sent })).result as { id: string; animation: Held };
      held.id = got.id;
      held.submodel ??= got.animation.submodel;
      openOf.set(docStore.state.tab ?? '', got.id);
      const at = list.findIndex((a) => a.id === got.id);
      if (at < 0) list = [...list, got.animation];
      else list = list.map((a) => (a.id === got.id ? got.animation : a));
      if (!dirty && anim === held && !same(anim, got.animation)) { anim = clone(got.animation); tell('list', 'anim'); }
      else tell('list');
      if (held.camera.some((m) => m.source.kind === 'view')) void askSources(got.id);
    } catch (err) {
      dirty = false;
      noticeError(err);
      stale = true;
    }
  }
}

export function flush(): Promise<void> {
  window.clearTimeout(timer);
  timer = 0;
  saving ??= save().finally(() => {
    saving = null;
    if (stale) refresh();
  });
  return saving;
}

const TOUCH = 0.12;

/** Camera moves that began or ended where a clip did still do after the clips changed; left alone when they would then meet. */
export function follow(before: Animation, next: Animation): void {
  if (!before.camera.length || !same(before.camera, next.camera) || same(before.clips, next.clips)) return;
  const was = layoutOf(before, ownLength).clips;
  const now = new Map(layoutOf(next, ownLength).clips.map((s) => [s.id, s]));
  const moved = next.camera.map((m) => {
    const stop = m.start + m.length;
    const first = was.find((s) => Math.abs(s.start - m.start) < TOUCH);
    const last = was.filter((s) => Math.abs(s.end - stop) < TOUCH && now.has(s.id)).pop();
    const start = (first && now.get(first.id)?.start) ?? m.start;
    const end = (last && now.get(last.id)?.end) ?? start + m.length;
    return { ...m, start: tenth(start), length: tenth(end - start >= 0.3 ? end - start : m.length) };
  }).sort((a, b) => a.start - b.start);
  if (moved.every((m, i) => i === 0 || m.start >= (moved[i - 1]?.start ?? 0) + (moved[i - 1]?.length ?? 0) - TOUCH)) next.camera = moved;
}

/** Changes the open animation at once in the window; the engine keeps it a moment later as one undo step. */
export function edit(fn: (a: Animation) => void): void {
  if (!anim) return;
  const next = clone(anim);
  fn(next);
  if (same(next, anim)) return;
  follow(anim, next);
  anim = next;
  dirty = anim.clips.length > 0;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { void flush(); }, SAVE_MS);
  tell('anim');
}
export const editClip = (id: string, fn: (c: Clip) => void): void => edit((a) => { const c = a.clips.find((x) => x.id === id); if (c) fn(c); });
export const editMove = (id: string, fn: (m: CameraItem) => void): void => edit((a) => {
  const m = a.camera.find((x) => x.id === id);
  if (m) fn(m);
  a.camera.sort((x, y) => x.start - y.start);
});

/** The same change shown while a pointer still drags, without saving it. */
export function show(next: Animation): void {
  anim = next;
  tell('anim');
}

export function choose(next: Pick): void {
  if (same(next, picked)) return;
  picked = next;
  tell('pick');
}

function settlePick(): void {
  if ((picked.what === 'clip' && !clipOf(picked.id)) || (picked.what === 'camera' && !moveOf(picked.id))) { picked = { what: 'none' }; tell('pick'); }
}

let stale = false;
let waiting = 0;
let turn = 0;
export function refresh(): void {
  if (dirty || saving || timer) { stale = true; return; }
  stale = false;
  window.clearTimeout(waiting);
  waiting = window.setTimeout(() => { void load(); }, loaded ? REFRESH_MS : 0);
}

async function load(): Promise<void> {
  const mine = ++turn;
  const tab = docStore.state.tab ?? '';
  try {
    const [a, p, v] = await Promise.all([api.run('anim.list'), api.run('path.list'), api.run('views.list')]);
    if (mine !== turn) return;
    if (dirty || saving || timer) { stale = true; return; }
    list = (a.result as { animations: Held[] }).animations;
    paths = (p.result as { paths: CameraPath[] }).paths;
    const names = (v.result as { views: SavedView[] }).views;
    views = names.map((n) => ({ ...n, scene: n.scene ?? views.find((x) => x.name === n.name)?.scene }));
    loaded = true;
    const want = openOf.get(tab);
    const next = list.find((x) => x.id === want) ?? (anim && !anim.id && anim.clips.length === 0 ? null : list[0]) ?? null;
    if (!same(next, anim)) anim = next ? clone(next) : null;
    if (anim) openOf.set(tab, anim.id);
    if (anim?.camera.some((m) => m.source.kind === 'view')) void askSources(anim.id);
    settlePick();
    tell('list', 'anim', 'library');
  } catch (err) {
    if (mine === turn && !loaded) noticeError(err);
  }
}

async function askSources(id: string): Promise<void> {
  try {
    const got = (await api.run('anim.get', { animation: id })).result as { views?: SavedView[] };
    let changed = false;
    for (const v of got.views ?? []) {
      const at = views.findIndex((x) => x.name === v.name);
      if (at >= 0 && same(views[at], v)) continue;
      views = at < 0 ? [...views, v] : views.map((x, i) => (i === at ? v : x));
      changed = true;
    }
    if (changed) tell('anim');
  } catch {
    return;
  }
}

async function loadTypes(): Promise<void> {
  try {
    const got = (await api.run('anim.types')).result as { kinds: KindInfo[]; types: CustomType[]; model_types: CustomType[]; normal: Recipe };
    kinds = translated(got.kinds);
    types = translated(got.types, (x) => !x.builtIn);
    guests = got.model_types;
    normal = got.normal;
    tell('library', 'anim');
  } catch (err) { noticeError(err); }
}

async function loadPresets(): Promise<void> {
  try {
    presets = translated(((await api.run('anim.presets')).result as { presets: AnimationPreset[] }).presets, (x) => !x.builtIn);
    tell('library');
  } catch (err) { noticeError(err); }
}

/** Asked once, when Animate is first shown; afterwards the engine's messages keep it true. */
export function startStudio(): void {
  if (asked) return;
  asked = true;
  let tab = docStore.state.tab ?? '';
  live.on('animations', refresh);
  live.on('animation-library', (m) => { if (m.what === 'presets') void loadPresets(); else void loadTypes(); });
  docStore.onChange(() => {
    const now = docStore.state.tab ?? '';
    if (now !== tab) { tab = now; window.clearTimeout(timer); timer = 0; dirty = false; anim = null; list = []; loaded = false; picked = { what: 'none' }; tell('list', 'anim', 'pick'); refresh(); void loadTypes(); }
    tell('doc');
  });
  void loadTypes();
  void loadPresets();
  refresh();
}

/** Takes up a changed list of saved views, which come without a message of their own. */
export function refreshSources(): void { if (asked) refresh(); }

export async function openAnimation(id: string): Promise<void> {
  if (anim?.id === id) return;
  await flush();
  const next = list.find((a) => a.id === id);
  if (!next) return;
  anim = clone(next);
  openOf.set(docStore.state.tab ?? '', id);
  picked = { what: 'none' };
  tell('list', 'anim', 'pick');
}

/** Opens an animation by its id, asking the engine first when the window does not know it yet. */
export async function openSaved(id: string): Promise<boolean> {
  startStudio();
  if (!list.some((a) => a.id === id)) { await flush(); await load(); }
  await openAnimation(id);
  return anim?.id === id;
}

const freeName = (): string => {
  for (let n = list.length + 1; ; n++) {
    const name = fill(AN.timeline.free, { n });
    if (!list.some((a) => a.name.toLowerCase() === name.toLowerCase())) return name;
  }
};

export function newClip(type: string, more: Partial<Clip> = {}): Clip {
  return { id: freeId(anim?.clips ?? [], 'c'), type, scope: { what: 'all' }, length: type === STILL ? 3 : null, speed: 1, reverse: false, delay: 0, hold: 0, join: { how: 'cut', seconds: 0 }, ...more };
}
function freeId(held: Array<{ id: string }>, letter: string): string {
  let n = 1;
  while (held.some((h) => h.id === `${letter}${n}`)) n++;
  return `${letter}${n}`;
}

/** Starts an animation of these clips in the model, open and chosen. */
export async function startNew(clips: Clip[], camera: CameraItem[] = [], name = freeName(), loop = false, endHold = END_HOLD): Promise<void> {
  await flush();
  begin(clips, camera, name, loop, endHold);
}
function begin(clips: Clip[], camera: CameraItem[] = [], name = freeName(), loop = false, endHold = END_HOLD): void {
  anim = { id: '', name, clips: clips.map((c, i) => ({ ...c, id: `c${i + 1}` })), camera: camera.map((m, i) => ({ ...m, id: `m${i + 1}` })), loop, endHold };
  picked = { what: 'none' };
  dirty = clips.length > 0;
  timer = window.setTimeout(() => { void flush(); }, 0);
  tell('list', 'anim', 'pick');
}

/** Puts a type into the chain, at the end or before the clip at this place; answers its id. */
export function addClip(type: string, at = -1): string {
  if (!anim) {
    begin([newClip(type)]);
    choose({ what: 'clip', id: 'c1' });
    return 'c1';
  }
  const made = newClip(type);
  edit((a) => { a.clips.splice(at < 0 ? a.clips.length : at, 0, made); });
  choose({ what: 'clip', id: made.id });
  return made.id;
}

export function moveClip(id: string, to: number): void {
  edit((a) => {
    const from = a.clips.findIndex((c) => c.id === id);
    const [clip] = a.clips.splice(from, 1);
    if (clip) a.clips.splice(Math.max(0, Math.min(a.clips.length, to)), 0, clip);
  });
}

export function duplicatePick(): void {
  const now = picked;
  if (!anim || now.what === 'none') return;
  if (now.what === 'clip') {
    const at = anim.clips.findIndex((c) => c.id === now.id);
    const from = anim.clips[at];
    if (!from) return;
    const made = { ...clone(from), id: freeId(anim.clips, 'c') };
    edit((a) => { a.clips.splice(at + 1, 0, made); });
    choose({ what: 'clip', id: made.id });
    return;
  }
  const from = moveOf(now.id);
  if (from) addMove(clone(from.source), from.length, from.start + from.length, from);
}

export const canRemove = (): boolean => (picked.what === 'clip' ? (anim?.clips.length ?? 0) > 1 : picked.what === 'camera');

export function removePick(): void {
  const now = picked;
  if (!anim || now.what === 'none' || !canRemove()) return;
  const row = now.what === 'clip' ? anim.clips : anim.camera;
  const at = row.findIndex((c) => c.id === now.id);
  const next = row[at + 1] ?? row[at - 1];
  edit((a) => {
    if (now.what === 'clip') a.clips = a.clips.filter((c) => c.id !== now.id);
    else a.camera = a.camera.filter((c) => c.id !== now.id);
  });
  choose(next ? { what: now.what, id: next.id } : { what: 'none' });
}

export function canSplit(): boolean {
  if (picked.what !== 'clip') return false;
  const c = clipOf(picked.id);
  if (!c) return false;
  const [a, b] = c.scope.what === 'steps' && c.scope.steps ? c.scope.steps : [1, stepCount()];
  return c.type === STILL || (c.scope.what === 'colours' ? (c.scope.colours?.length ?? 0) > 1 : c.scope.what === 'parts' ? (c.scope.parts?.length ?? 0) > 1 : b > a);
}

/** Two clips in place of one: the earlier steps, colours or parts in the first, the others in the second, cut where the playhead is. */
export function splitPick(at: number): void {
  if (!canSplit() || picked.what !== 'clip') return;
  const id = picked.id;
  const slot = layout().clips.find((s) => s.id === id);
  const inside = slot ? (at - slot.start - slot.delay) / slot.play : 0.5;
  const share = inside > 0.02 && inside < 0.98 ? inside : 0.5;
  edit((a) => {
    const i = a.clips.findIndex((c) => c.id === id);
    const one = a.clips[i];
    if (!one) return;
    const two = { ...clone(one), id: freeId(a.clips, 'c'), delay: 0, join: { how: 'cut' as const, seconds: 0 } };
    const whole = one.length ?? ownLength(one);
    let part = share;
    const cut = <T>(from: T[]): [T[], T[]] => { const n = Math.max(1, Math.min(from.length - 1, Math.round(from.length * share))); part = n / from.length; return [from.slice(0, n), from.slice(n)]; };
    if (one.scope.what === 'colours') { const [x, y] = cut(one.scope.colours ?? []); one.scope = { what: 'colours', colours: x }; two.scope = { what: 'colours', colours: y }; }
    else if (one.scope.what === 'parts') { const [x, y] = cut(one.scope.parts ?? []); one.scope = { what: 'parts', parts: x }; two.scope = { what: 'parts', parts: y }; }
    else if (one.type !== STILL) {
      const [first, last] = one.scope.what === 'steps' && one.scope.steps ? one.scope.steps : [1, stepCount()];
      const n = Math.max(1, Math.min(last - first, Math.round((last - first + 1) * share)));
      part = n / (last - first + 1);
      one.scope = { what: 'steps', steps: [first, first + n - 1] };
      two.scope = { what: 'steps', steps: [first + n, last] };
      if (one.reverse || recipeReversed(one.type)) [one.scope, two.scope] = [two.scope, one.scope];
    }
    one.hold = 0;
    one.length = tenth(Math.max(0.1, whole * part));
    two.length = tenth(Math.max(0.1, whole * (1 - part)));
    a.clips.splice(i + 1, 0, two);
  });
}
const recipeReversed = (type: string): boolean => kinds.find((k) => k.id === type)?.reverse === true;

/** The nearest start at or after 0 where a camera move of this length touches no other. */
export function freeStart(start: number, length: number, others: CameraItem[]): number {
  const row = [...others].sort((a, b) => a.start - b.start);
  let best = Infinity;
  let from = 0;
  const offer = (low: number, high: number): void => {
    if (high - low < length - 0.001) return;
    const at = Math.max(low, Math.min(high - length, start));
    if (Math.abs(at - start) < Math.abs(best - start)) best = at;
  };
  for (const m of row) { offer(from, m.start); from = Math.max(from, m.start + m.length); }
  offer(from, Infinity);
  return best;
}

export function addMove(source: CameraSource, length?: number, at = 0, like?: CameraItem): string {
  if (!anim) begin([newClip('rain')]);
  if (!anim) return '';
  const now = layout();
  const start = freeStart(tenth(Math.min(at, now.content)), 0.5, anim.camera);
  const next = Math.min(Infinity, ...anim.camera.filter((m) => m.start > start).map((m) => m.start));
  const room = Math.min(next, now.clipEnd > start + 0.5 ? now.clipEnd : Infinity) - start;
  const long = length ?? (Number.isFinite(room) ? room : 4);
  const made: CameraItem = { ease: 'in-out', blend: 0.8, ...like, id: freeId(anim.camera, 'm'), start: tenth(start), length: tenth(Math.max(0.5, Math.min(long, next - start))), source };
  edit((a) => { a.camera.push(made); a.camera.sort((x, y) => x.start - y.start); });
  choose({ what: 'camera', id: made.id });
  return made.id;
}

/** Makes every clip and camera move longer or shorter by the same share, so that the whole takes this long. */
export function stretch(total: number): void {
  const now = layout();
  if (!anim || now.content <= 0) return;
  const by = Math.max(0.2, total - anim.endHold) / now.content;
  const far = (n: number): number => Math.round(n * by * 100) / 100;
  edit((a) => {
    for (const c of a.clips) {
      c.length = Math.min(600, Math.max(0.1, far(c.length ?? ownLength(c))));
      c.delay = Math.min(60, far(c.delay));
      c.hold = Math.min(60, far(c.hold));
      c.join.seconds = Math.min(30, far(c.join.seconds));
    }
    for (const m of a.camera) {
      m.start = far(m.start);
      m.length = Math.min(600, Math.max(0.1, far(m.length)));
      m.blend = Math.min(30, far(m.blend));
    }
  });
}

export async function usePreset(id: string): Promise<boolean> {
  await flush();
  const got = await runFor('anim.preset_apply', { preset: id });
  if (!got) return false;
  const made = (got.result as { animation: Held }).animation;
  list = [...list.filter((a) => a.id !== made.id), made];
  anim = clone(made);
  openOf.set(docStore.state.tab ?? '', made.id);
  picked = { what: 'none' };
  tell('list', 'anim', 'pick');
  refresh();
  return true;
}

export function duplicateAnimation(): void {
  if (!anim) return;
  const { clips, camera, loop, endHold } = clone(anim);
  let name = fill(AN.timeline.copyName, { name: anim.name.slice(0, 66) });
  for (let n = 2; list.some((a) => a.name.toLowerCase() === name.toLowerCase()); n++) name = fill(AN.timeline.copyName, { name: `${anim.name.slice(0, 62)} ${n}` });
  void startNew(clips, camera, name, loop, endHold);
}

export async function removeAnimation(): Promise<void> {
  if (!anim) return;
  await flush();
  const gone = anim;
  if (gone.id && !(await runFor('anim.remove', { animation: gone.id }))) return;
  list = list.filter((a) => a.id !== gone.id);
  anim = list.length ? clone(list[list.length - 1] as Held) : null;
  if (anim) openOf.set(docStore.state.tab ?? '', anim.id);
  else openOf.delete(docStore.state.tab ?? '');
  picked = { what: 'none' };
  tell('list', 'anim', 'pick');
  if (gone.id) noticeAction(fill(AN.timeline.deleted, { name: gone.name }), { label: commands.get('edit.undo')?.title ?? '', run: () => { void undo(); } });
}

/** A build that suits the model: the first steps one way, the rest another, then a turn round the finished model. */
export async function buildForMe(): Promise<void> {
  const n = stepCount();
  const count = allParts().length;
  const long = Math.max(4, Math.min(16, 3 + count * 0.12));
  const half = Math.ceil(n / 2);
  const many = n >= 4;
  const clips = many
    ? [newClip('rain', { scope: { what: 'steps', steps: [1, half] }, length: tenth(long * 0.55) }), newClip('pop', { scope: { what: 'steps', steps: [half + 1, n] }, length: tenth(long * 0.45), join: { how: 'overlap', seconds: 0.4 } }), newClip(STILL, { length: 6 })]
    : [newClip(count > 6 ? 'custom:float-in' : 'rain', { length: tenth(long) }), newClip(STILL, { length: 6 })];
  const built = tenth(many ? long - 0.4 : long);
  const move = (start: number, length: number, turns: number, height: number, distance: number, blend: number): CameraItem => ({ id: '', start, length, ease: start ? 'in-out' : 'linear', blend, source: { kind: 'orbit', turns, height, distance } });
  await startNew(clips, [move(0, built, 0.25, 26, 1.15, 0.8), move(built, 6, 1, 18, 1, 1)]);
}
