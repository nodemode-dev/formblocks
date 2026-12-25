import { api } from '../../io/api';
import { live } from '../../io/live';
import type { CameraPath, PathKey } from '../../view/anim-types';
import { cameraLink } from '../../view/camera-link';
import { pathEditor, whenPathEditor, type KeyPart } from '../../view/path-edit';
import { pathSeconds } from '../../view/path-curve';
import type { MadePath, ReadyPath } from '../../view/path-make';
import { awake } from '../awake';
import { commands } from '../commands';
import { docStore } from '../doc-store';
import { store, stored } from '../dom';
import { notice, noticeAction, noticeError } from '../notice';
import { CP } from '../path-strings';
import { runFor, undo } from '../run';
import { fill } from '../strings';
import { onWorkspace, workspace } from '../workspaces';

export type KeyLook = 'model' | 'part' | 'own';
export interface WorkKey extends PathKey { look?: KeyLook }
/** A path as it is worked on, in the axes of the 3D view. Its id is empty until the engine has it. */
export interface Work { id: string; mark: number; name: string; smooth: boolean; closed: boolean; steady: boolean; look: 'model' | 'own'; keys: WorkKey[] }
export type PathChange = 'list' | 'path' | 'pick' | 'time' | 'state';

type Answer = CameraPath & { look?: unknown; keys: Array<PathKey & { look?: unknown }> };

const GAP = 2;
const LEAST_GAP = 0.1;
const POINTS_MOST = 200;
const PREVIEW = 'formblocks.pathPreview';

let list: Work[] = [];
let open: Work | null = null;
let shown: Work | null = null;
let index = -1;
let part: KeyPart = 'eye';
let seconds = 0;
let flying = false;
let looking = false;
let recording = false;
let recorded = 0;
let preview = stored(PREVIEW) !== 'off';
let whilePlaying = false;
let marks = 0;
const watchers = new Set<(what: PathChange) => void>();

export const paths = {
  get list(): Work[] { return list; },
  get open(): Work | null { return open; },
  get index(): number { return index; },
  get key(): WorkKey | null { return open?.keys[index] ?? null; },
  get seconds(): number { return seconds; },
  get length(): number { return open && open.keys.length > 1 ? lengthOf(open) : 0; },
  get flying(): boolean { return flying; },
  get looking(): boolean { return looking; },
  get recording(): boolean { return recording; },
  get recorded(): number { return recorded; },
  get preview(): boolean { return preview; },
  get whilePlaying(): boolean { return whilePlaying; },
};

export function onPaths(fn: (what: PathChange) => void): void { watchers.add(fn); }
function tell(...what: PathChange[]): void { for (const w of what) for (const fn of watchers) fn(w); }

/** The path's points no longer share the model's middle; those that still look there keep saying so. */
function freed(w: Work): void {
  if (w.look === 'model') for (const k of w.keys) k.look ??= 'model';
  w.look = 'own';
}

export const lengthOf = (w: Work): number => pathSeconds(w.keys, w.closed && w.keys.length > 2);
const clone = (w: Work): Work => ({ ...w, keys: w.keys.map((k) => ({ ...k })) });
const middle = (): number[] => pathEditor()?.middle() ?? [0, 0, 0];
const lookOf = (v: unknown): KeyLook | undefined => (v === 'model' || v === 'part' || v === 'own' ? v : undefined);

function fromAnswer(p: Answer): Work {
  const keys = (p.scene?.keys ?? []).map((k, i) => { const look = lookOf(p.keys[i]?.look); return { ...k, ...(look ? { look } : {}) }; });
  return { id: p.id, mark: ++marks, name: p.name, smooth: p.smooth, closed: p.closed, steady: p.steady, look: p.look === 'model' ? 'model' : 'own', keys };
}

function freeName(base: string): string {
  const taken = new Set(list.map((p) => p.name.toLowerCase()));
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base} ${n}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}

function nextName(): string {
  const taken = new Set(list.map((p) => p.name.toLowerCase()));
  for (let n = 1; ; n++) {
    const name = fill(CP.free, { n });
    if (!taken.has(name.toLowerCase())) return name;
  }
}

/** Hands the path to the 3D view, as it is or as a drag has it now. */
function draw(work: Work | null = open): void {
  shown = work;
  const e = pathEditor();
  if (!e) return;
  const on = workspace() === 'animate' ? work : null;
  e.set(on, index, part);
  if (!on) return;
  const at = !flying && index >= 0 ? e.times[index] : undefined;
  seconds = Math.min(at ?? seconds, e.length);
  e.setTime(seconds);
}

let sending = false;
let again = false;
let stale = false;
let turn = 0;

const sent = (w: Work): Record<string, unknown> => ({
  ...(w.id ? { id: w.id } : {}), name: w.name, smooth: w.smooth, closed: w.closed, steady: w.steady, look: w.look,
  scene: { keys: w.keys.map((k) => ({ ...k, at: Number(k.at.toFixed(4)) })) },
});

async function save(): Promise<void> {
  again = true;
  if (sending) return;
  sending = true;
  try {
    while (again && open && open.keys.length > 1) {
      again = false;
      const held = open;
      const got = (await api.run('path.save', { path: sent(held) })).result as { id: string; path: Answer };
      const made = fromAnswer(got.path);
      const at = list.findIndex((p) => p.id === got.id);
      list = at < 0 ? [...list, made] : list.map((p, i) => (i === at ? made : p));
      if (open && open.mark === held.mark && !open.id) open = { ...open, id: got.id };
      tell('list');
    }
  } catch (err) {
    noticeError(err);
    stale = true;
  } finally {
    sending = false;
    again = false;
    if (stale) void load();
  }
}

export async function load(): Promise<void> {
  if (sending) { stale = true; return; }
  stale = false;
  const mine = ++turn;
  try {
    const got = (await api.run('path.list')).result as { paths: Answer[] };
    if (mine !== turn) return;
    if (sending) { stale = true; return; }
    list = got.paths.map(fromAnswer);
    if (open?.id) {
      const now = list.find((p) => p.id === open?.id);
      open = now ? clone(now) : null;
      if (!open) index = -1;
      if (index >= (open?.keys.length ?? 0)) index = -1;
      draw();
    }
    tell('list', 'path', 'pick', 'time');
  } catch (err) {
    if (mine === turn) noticeError(err);
  }
}

/** Changes the open path at once in the window; the engine keeps it as one undo step. */
function change(fn: (w: Work) => void): void {
  if (!open) return;
  const next = clone(open);
  fn(next);
  open = next;
  draw();
  tell('path', 'pick', 'time');
  void save();
}

export function openPath(id: string | null): void {
  if (id !== null && open?.id === id) return;
  const found = list.find((p) => p.id === id);
  if (id !== null && !found) return;
  begin(found ? clone(found) : null, false);
}

function begin(work: Work | null, keep: boolean, pickAt = -1): void {
  setLooking(false);
  pathEditor()?.fly(false);
  open = work;
  index = pickAt;
  part = 'eye';
  seconds = 0;
  draw();
  tell('path', 'pick', 'time', 'list');
  if (keep) void save();
}

export function pick(at: number, which: KeyPart = 'eye'): void {
  if (!open) return;
  if (at >= 0 && flying) pathEditor()?.fly(false);
  index = at < open.keys.length ? at : -1;
  part = which;
  draw();
  tell('pick', 'time');
}

function start(made: MadePath | { keys: WorkKey[] }, name: string, look: 'model' | 'own', pickAt = -1): void {
  begin({ id: '', mark: ++marks, name, smooth: true, closed: false, steady: true, look, ...made }, made.keys.length > 1, pickAt);
}

function keyHere(look: 'model' | 'own', at: number): WorkKey {
  const p = pathEditor()?.pose() ?? { position: [0, 0, 100], target: [0, 0, 0], fov: 40 };
  return { position: p.position, target: look === 'model' ? middle() : p.target, fov: p.fov, at, look };
}

/** The view seen now becomes the next point; the first one begins a path. */
export function addPoint(): void {
  if (!open) { start({ keys: [keyHere('own', 0)] }, nextName(), 'own', 0); return; }
  if (open.keys.length >= POINTS_MOST) return;
  const last = open.keys[open.keys.length - 1]?.at ?? 0;
  const gap = open.keys.length > 1 ? last / (open.keys.length - 1) : GAP;
  const key = keyHere(open.look, last + gap);
  setLooking(false);
  index = open.keys.length;
  part = 'eye';
  change((w) => { w.keys.push(key); });
}

export function freshPath(): void {
  begin(null, false);
  addPoint();
}

export function insertAt(segment: number, share: number): void {
  const made = pathEditor()?.place(segment, share);
  if (!open || !made || open.keys.length >= POINTS_MOST) return;
  const look = open.look;
  index = segment + 1;
  part = 'eye';
  change((w) => { w.keys.splice(segment + 1, 0, { ...made, ...(look === 'model' ? { target: middle() } : {}), look }); });
}

/** The keyboard's way to a point on the line: where the small camera is now. */
export function insertHere(): void {
  const at = pathEditor()?.split(seconds);
  if (at) insertAt(at.segment, at.share);
}

const settleTimes = (keys: WorkKey[]): void => {
  const first = keys[0]?.at ?? 0;
  for (const k of keys) k.at -= first;
};

export function removePoint(at = index): void {
  if (!open || at < 0) return;
  if (open.keys.length < 3) { notice(CP.two, 'info'); return; }
  index = Math.min(at, open.keys.length - 2);
  part = 'eye';
  change((w) => { w.keys.splice(at, 1); settleTimes(w.keys); });
}

export function movePoint(at: number, to: number): void {
  index = to;
  change((w) => {
    const times = w.keys.map((k) => k.at);
    const [key] = w.keys.splice(at, 1);
    if (key) w.keys.splice(to, 0, key);
    w.keys.forEach((k, i) => { k.at = times[i] ?? k.at; });
  });
}

export const setPath = (fields: Partial<Pick<Work, 'smooth' | 'closed' | 'steady'>>): void => change((w) => { Object.assign(w, fields); });

export function setLength(whole: number): void {
  change((w) => {
    const by = whole / Math.max(0.01, lengthOf(w));
    for (const k of w.keys) k.at *= by;
  });
}

/** The time from the point before; every later point moves along. */
export function setGap(gap: number): void {
  const at = index;
  change((w) => {
    const by = Math.max(LEAST_GAP, gap) - ((w.keys[at]?.at ?? 0) - (w.keys[at - 1]?.at ?? 0));
    for (let i = at; i < w.keys.length; i++) { const k = w.keys[i]; if (k) k.at += by; }
  });
}

export const setLens = (fov: number): void => change((w) => { const k = w.keys[index]; if (k) k.fov = fov; });

export function showLens(fov: number): void {
  if (!open) return;
  const now = clone(open);
  const k = now.keys[index];
  if (k) k.fov = fov;
  draw(now);
}

export function setLook(look: 'model' | 'own'): void {
  change((w) => {
    w.look = look;
    if (look === 'model') for (const k of w.keys) { k.target = middle(); k.look = 'model'; }
  });
}

/** Answers false when nothing is selected to look at. */
export function setKeyLook(look: KeyLook): boolean {
  const at = look === 'part' ? (docStore.state.selection.length ? pathEditor()?.middle(docStore.state.selection) ?? null : null) : look === 'model' ? middle() : null;
  if (look === 'part' && !at) { notice(CP.noPart, 'info'); return false; }
  if (look === 'own') part = 'target';
  change((w) => {
    const k = w.keys[index];
    if (!k) return;
    if (look !== 'model') freed(w);
    k.look = look;
    if (at) k.target = at;
  });
  return true;
}

export function useView(): void {
  const at = index;
  const was = open?.keys[at];
  if (!open || !was) return;
  const key = keyHere(open.look, was.at);
  setLooking(false);
  change((w) => { w.keys[at] = key; });
}

const words: Record<ReadyPath, string> = CP.made;
export function makeReady(kind: ReadyPath): void {
  const e = pathEditor();
  if (!e) return;
  start(e.ready(kind), freeName(words[kind]), 'model');
  e.overview();
  e.fly(true);
}

export async function throughCameras(): Promise<void> {
  try {
    const views = ((await api.run('views.list')).result as { views: Array<{ name: string }> }).views;
    if (views.length < 2) { notice(CP.twoViews, 'info'); return; }
    const got = await runFor('path.save', { name: freeName(CP.made.cameras), from_views: views.map((v) => v.name), smooth: true, steady: true });
    if (!got) return;
    const made = fromAnswer((got.result as { path: Answer }).path);
    list = [...list.filter((p) => p.id !== made.id), made];
    openPath(made.id);
    pathEditor()?.overview();
    pathEditor()?.fly(true);
  } catch (err) { noticeError(err); }
}

export async function record(): Promise<void> {
  const e = pathEditor();
  if (!e) return;
  if (recording) { e.stopRecording(); return; }
  begin(null, false);
  recording = true;
  recorded = 0;
  tell('state');
  const made = await awake(() => e.record((s) => { recorded = s; tell('state'); }));
  recording = false;
  tell('state');
  if (!made) { notice(CP.nothing, 'info'); return; }
  start(made, nextName(), 'own');
  e.overview();
}

export function rename(id: string, name: string): void {
  if (open?.id === id) { change((w) => { w.name = name; }); return; }
  void runFor('path.save', { path: { id, name } }).then(() => load());
}

export function duplicate(): void {
  if (!open || open.keys.length < 2) return;
  begin({ ...clone(open), id: '', mark: ++marks, name: freeName(fill(CP.copy, { name: open.name.slice(0, 66) })) }, true);
}

export async function reverse(): Promise<void> {
  if (!open?.id) return;
  const n = open.keys.length;
  if (index >= 0) index = open.closed ? (n - index) % n : n - 1 - index;
  if (await runFor('path.reverse', { path: open.id })) await load();
}

export async function removePath(id = open?.id): Promise<void> {
  if (!id) { openPath(null); return; }
  const gone = list.find((p) => p.id === id);
  if (open?.id === id) openPath(null);
  if (!gone || !(await runFor('path.remove', { path: id }))) return;
  list = list.filter((p) => p.id !== id);
  tell('list');
  noticeAction(fill(CP.deleted, { name: gone.name }), { label: commands.get('edit.undo')?.title ?? '', run: () => { void undo(); } });
}

export function seek(to: number): void {
  const e = pathEditor();
  if (!e || !open) return;
  e.fly(false);
  if (index >= 0) { index = -1; draw(); tell('pick'); }
  seconds = Math.max(0, Math.min(e.length, to));
  e.setTime(seconds);
  tell('time');
}

export function toggleFly(): void {
  const e = pathEditor();
  if (!e || !open) return;
  if (!e.flies && index >= 0) { index = -1; draw(); tell('pick'); }
  e.fly(!e.flies);
}

export function setLooking(on: boolean): void {
  if (on === looking || (on && (open?.keys.length ?? 0) < 2)) return;
  looking = on;
  cameraLink()?.flush();
  pathEditor()?.look(on);
  tell('state');
}

export function setPreview(on: boolean): void {
  preview = on;
  store(PREVIEW, on ? 'on' : 'off');
  tell('state');
}

export function setWhilePlaying(on: boolean): void {
  whilePlaying = on;
  pathEditor()?.showWhilePlaying(on);
  tell('state');
}

/** Esc goes one step back: out of the recording, the look through, the point, then the path. */
export function stepBack(): boolean {
  if (recording) { pathEditor()?.stopRecording(); return true; }
  if (!open) return false;
  if (looking) setLooking(false);
  else if (flying) pathEditor()?.fly(false);
  else if (index >= 0) pick(-1);
  else openPath(null);
  return true;
}

whenPathEditor((e) => {
  e.bind({
    pick: (at, which) => pick(at ?? -1, which),
    drag(at, which, to, done) {
      if (!open) return;
      if (!to) { draw(); return; }
      const move = (w: Work): void => {
        const k = w.keys[at];
        if (!k) return;
        if (which === 'eye') { k.position = to; return; }
        k.target = to;
        freed(w);
        k.look = 'own';
      };
      if (done) { change(move); return; }
      const now = clone(open);
      move(now);
      draw(now);
      tell('time');
    },
    insert: insertAt,
    time(now, on) {
      seconds = now;
      const turned = on !== flying;
      flying = on;
      tell(...(turned ? ['time', 'state'] as const : ['time'] as const));
    },
    lookEnded() {
      looking = false;
      tell('state');
    },
  });
  draw();
});

let asked = false;
let tab: string | undefined;
export function startPaths(): void {
  if (asked) return;
  asked = true;
  tab = docStore.state.tab;
  live.on('animations', () => { void load(); });
  docStore.onChange(() => {
    if (docStore.state.tab === tab) return;
    tab = docStore.state.tab;
    list = [];
    begin(null, false);
    void load();
  });
  void load();
}

onWorkspace((now, before) => {
  if (now === 'animate' || before !== 'animate') return;
  if (recording) pathEditor()?.stopRecording();
  setLooking(false);
  pathEditor()?.fly(false);
  draw(null);
});
onWorkspace((now) => { if (now === 'animate' && open && shown !== open) draw(); });
