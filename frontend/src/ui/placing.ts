import { api, call, type Pose, type Ray } from '../io/api';
import { setDragPort, setHoldingCopies, showDragGhosts, type DragGhost } from '../view/drag-hub';
import { currentColour, onCurrentColour } from './current-colour';
import { docStore } from './doc-store';
import { store, stored } from './dom';
import { onViewportPointer, setPicking, showGhost } from './model-view';
import type { PointerPhase } from './mounts';
import { notice, noticeError, noticeOver } from './notice';
import { runCommand } from './run';
import { S, fill } from './strings';

export type Axis = 'x' | 'y' | 'z';

interface Held { part: string; colour: number; rotation: number[]; token: number }
interface Free { ray: Ray; scene: Pose; snapped: boolean; marks: number[][] }

const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const SCENE_SENSE: Record<Axis, number> = { x: 1, y: -1, z: -1 };

let held: Held | null = null;
let serial = 0;
let lastRay: Ray | null = null;
let free: Free | null = null;
let blocked = false;
let busy = false;
let queued: Ray | null = null;
let dropping = false;
let lastAt: number[] | null = null;
const pickListeners = new Set<(part: string | null) => void>();
const where = new Set<(at: number[] | null) => void>();
let told = '';
const tell = (text: string): void => { told = text; notice(text); };

const KEEP = 'formblocks.keepHolding';

export const keepHolding = (): boolean => stored(KEEP) !== 'off';

export function setKeepHolding(on: boolean): void { store(KEEP, on ? 'on' : 'off'); }

export const holding = (): boolean => held !== null || drag?.hold === true;
export const heldPart = (): string | null => held?.part ?? null;

export function onPick(fn: (part: string | null) => void): void { pickListeners.add(fn); }

export function onPointerPlace(fn: (at: number[] | null) => void): void { where.add(fn); }

function quarter(axis: Axis, turns: number): number[] {
  const t = ((turns % 4) + 4) % 4;
  const c = [1, 0, -1, 0][t] ?? 1;
  const s = [0, 1, 0, -1][t] ?? 0;
  if (axis === 'x') return [1, 0, 0, 0, c, -s, 0, s, c];
  if (axis === 'y') return [c, 0, s, 0, 1, 0, -s, 0, c];
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

function times(a: number[], b: number[]): number[] {
  const out: number[] = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    let v = 0;
    for (let k = 0; k < 3; k++) v += (a[r * 3 + k] ?? 0) * (b[k * 3 + c] ?? 0);
    out.push(Math.round(v * 1e6) / 1e6 + 0);
  }
  return out;
}

function draw(): void {
  if (!held) { showGhost(null); return; }
  if (!free) {
    showGhost({ part: held.part, colour: held.colour, position: lastAt ?? [], rotation: held.rotation, blocked: false, snapped: false });
    return;
  }
  lastAt = free.scene.position;
  showGhost({ part: held.part, colour: held.colour, position: free.scene.position, rotation: free.scene.rotation, blocked, snapped: free.snapped, marks: free.marks });
}

async function ask(ray: Ray): Promise<void> {
  const h = held;
  if (!h) return;
  busy = true;
  try {
    const answer = await api.preview({ part: h.part, colour: h.colour, ray, rotation: h.rotation });
    if (held?.token !== h.token || !answer.ldraw || !answer.position || !answer.rotation) return;
    blocked = answer.blocked;
    if (!answer.blocked || !free) free = { ray, scene: { position: answer.position, rotation: answer.rotation }, snapped: answer.snapped, marks: answer.marks ?? [] };
    for (const fn of where) fn(answer.ldraw.position);
    draw();
  } catch (err) {
    if (held?.token === h.token) { noticeError(err); cancelPick(); }
  } finally {
    busy = false;
    const next = queued;
    queued = null;
    if (next && held) void ask(next);
  }
}

function aim(ray: Ray): void {
  lastRay = ray;
  if (busy) queued = ray;
  else void ask(ray);
}

export function pick(part: string, colour = currentColour()): void {
  if (drag?.hold) endDrag(drag);
  held = { part, colour, rotation: IDENTITY.slice(), token: ++serial };
  free = null;
  lastAt = null;
  blocked = false;
  setPicking(true);
  tell(fill(S.place.holding, { part: part.replace(/\.dat$/i, '') }));
  for (const fn of pickListeners) fn(part);
  draw();
}

export function cancelPick(): void {
  if (!held) return;
  held = null;
  free = null;
  queued = null;
  setPicking(false);
  showGhost(null);
  for (const fn of where) fn(null);
  for (const fn of pickListeners) fn(null);
  noticeOver(told);
}

export function turnHeld(axis: Axis, turns: number): void {
  if (!held) return;
  held.rotation = times(quarter(axis, turns * SCENE_SENSE[axis]), held.rotation);
  held.token = ++serial;
  free = null;
  if (lastRay) aim(lastRay);
}

export async function drop(): Promise<void> {
  if (drag?.hold) {
    if (drag.ray) await put(drag, drag.ray, false);
    return;
  }
  const h = held;
  if (!h || !free || blocked || dropping) {
    if (h && blocked) notice(S.place.blocked, 'error');
    return;
  }
  dropping = true;
  const at = free;
  const ok = await runCommand('part.place_at_ray', { part: h.part, colour: h.colour, origin: at.ray.origin, direction: at.ray.dir, rotation: h.rotation });
  dropping = false;
  if (ok && held?.token === h.token) {
    if (!keepHolding()) { cancelPick(); return; }
    held.token = ++serial;
    if (lastRay) aim(lastRay);
  }
}

onViewportPointer((ray, phase) => {
  if (drag?.hold) { steerHold(drag, ray, phase); return true; }
  if (!held) return false;
  if (phase === 'cancel') { cancelPick(); return true; }
  if (phase === 'commit') void drop();
  else aim(ray);
  return true;
});

onCurrentColour((code) => {
  if (!held) return;
  held.colour = code;
  draw();
});

docStore.onChange((c) => {
  const d = drag;
  if (!d) return;
  const left = c.before !== null && c.before.editing.join('/') !== docStore.state.editing.join('/');
  if (c.reset || left || d.ids.some((id) => c.removed.has(id))) endDrag(d);
});

interface Moved { id: string; position: number[]; rotation: number[]; ldraw: Pose }
interface DragAnswer { blocked: boolean; snapped: boolean; marks?: number[][]; lead: string; moves: Moved[]; ldraw: Pose | null; held: number | null }

interface Dragging {
  grab: string;
  ids: string[];
  copy: boolean;
  rotation: number[];
  turned: boolean;
  token: number;
  ray: Ray | null;
  press: Ray | null;
  held: number | null;
  free: boolean;
  blocked: boolean;
  show: (ghosts: DragGhost[] | null) => void;
  shown: DragGhost[] | null;
  busy: Promise<void> | null;
  queued: boolean;
  hold?: boolean;
}

let drag: Dragging | null = null;
const SETTLE_MS = 600;

export const dragging = (): boolean => drag !== null;

const sceneRotation = (matrix: number[]): number[] => [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => matrix[i] ?? 0);

const holdBy = (d: Dragging): Record<string, unknown> => (d.held !== null ? { held: d.held } : {});

function dragBody(d: Dragging, ray: Ray): Record<string, unknown> {
  const grip = d.held !== null ? { held: d.held } : d.press ? { press: d.press } : {};
  return { grab: d.grab, ray, ids: d.ids, copy: d.copy, ...grip, ...(d.turned ? { rotation: d.rotation } : {}), ...(d.free ? { snap: false } : {}) };
}

function ghostsOf(answer: DragAnswer): DragGhost[] {
  const out: DragGhost[] = [];
  for (const m of answer.moves) {
    const p = docStore.placements.get(m.id);
    if (!p) continue;
    out.push({ id: m.id, part: p.part, colour: p.colour, position: m.position, rotation: m.rotation, blocked: answer.blocked, marks: m.id === answer.lead ? answer.marks ?? [] : [] });
  }
  return out;
}

async function askDrag(d: Dragging): Promise<void> {
  const ray = d.ray;
  if (!ray) return;
  const token = d.token;
  try {
    const answer = await call<DragAnswer>('POST', '/api/place/drag', dragBody(d, ray));
    if (drag !== d || d.token !== token) return;
    d.blocked = answer.blocked;
    if (d.held === null && answer.held !== null && answer.held !== undefined) d.held = answer.held;
    if (answer.blocked && d.shown) d.shown = d.shown.map((g) => ({ ...g, blocked: true, marks: [] }));
    else if (answer.moves.length) d.shown = ghostsOf(answer);
    if (d.shown) d.show(d.shown);
    for (const fn of where) fn(answer.ldraw?.position ?? null);
  } catch (err) {
    if (drag === d) { noticeError(err); endDrag(d); }
  }
}

function pump(d: Dragging): void {
  if (d.busy) { d.queued = true; return; }
  d.busy = askDrag(d).finally(() => {
    d.busy = null;
    if (d.queued && drag === d) { d.queued = false; pump(d); }
  });
}

function endDrag(d: Dragging): void {
  if (drag !== d) return;
  drag = null;
  d.token = ++serial;
  d.show(null);
  for (const fn of where) fn(null);
  noticeOver(told);
  if (d.hold) {
    setHoldingCopies(false);
    setPicking(false);
  }
}

function settled(): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(done, SETTLE_MS);
    const off = docStore.onChange(done);
    function done(): void {
      window.clearTimeout(timer);
      off();
      resolve();
    }
  });
}

export function turnDrag(axis: Axis, turns: number): boolean {
  const d = drag;
  if (!d) return false;
  d.rotation = times(quarter(axis, turns * SCENE_SENSE[axis]), d.rotation);
  d.turned = true;
  d.token = ++serial;
  if (d.ray) pump(d);
  return true;
}

export function cancelDrag(): boolean {
  if (!drag) return false;
  endDrag(drag);
  return true;
}

const countOf = (n: number): string => (n === 1 ? S.place.one : fill(S.place.many, { n }));

async function put(d: Dragging, ray: Ray, free: boolean): Promise<void> {
  d.ray = ray;
  d.free = free;
  while (d.busy) await d.busy;
  if (drag !== d) return;
  await askDrag(d);
  if (drag !== d) return;
  if (d.blocked) {
    notice(S.place.blocked, 'error');
    if (!d.hold) endDrag(d);
    return;
  }
  const params = { grab: d.grab, origin: ray.origin, direction: ray.dir, ids: d.ids, ...holdBy(d), ...(d.turned ? { rotation: d.rotation } : {}), ...(d.free ? { snap: false } : {}) };
  const changed = settled();
  if (await runCommand(d.copy ? 'part.duplicate_at_ray' : 'part.move_at_ray', params)) await changed;
  if (!d.hold || !keepHolding()) { endDrag(d); return; }
  if (drag !== d) return;
  d.token = ++serial;
  pump(d);
}

function steerHold(d: Dragging, ray: Ray, phase: PointerPhase): void {
  if (phase === 'cancel') endDrag(d);
  else if (phase === 'commit') void put(d, ray, false);
  else {
    d.ray = ray;
    pump(d);
  }
}

export function holdCopies(): boolean {
  const ids = docStore.state.selection.filter((id) => docStore.placements.get(id)?.use === false);
  const grab = ids[0];
  const grabbed = grab ? docStore.placements.get(grab) : undefined;
  if (held || drag || !grab || !grabbed) return false;
  drag = { grab, ids, copy: true, hold: true, rotation: sceneRotation(grabbed.matrix), turned: false, token: ++serial, ray: null, press: null, held: null, free: false, blocked: false, show: showDragGhosts, shown: null, busy: null, queued: false };
  setHoldingCopies(true);
  setPicking(true);
  tell(fill(S.place.holdingCopies, { count: countOf(ids.length) }));
  return true;
}

setDragPort({
  begin(how, show) {
    const grabbed = docStore.placements.get(how.grab);
    if (held || drag || !grabbed) return null;
    if (grabbed.use) {
      notice(S.place.useStays);
      return null;
    }
    const chosen = docStore.state.selection;
    let ids: string[];
    if (chosen.includes(how.grab)) ids = chosen.slice();
    else if (how.extend) {
      ids = [...chosen, how.grab];
      void runCommand('select.add', { ids: [how.grab] });
    } else {
      ids = [how.grab];
      void runCommand('select.set', { ids });
    }
    const d: Dragging = { grab: how.grab, ids, copy: how.copy, rotation: sceneRotation(grabbed.matrix), turned: false, token: ++serial, ray: null, press: how.press, held: null, free: false, blocked: false, show, shown: null, busy: null, queued: false };
    drag = d;
    tell(fill(how.copy ? S.place.copying : S.place.moving, { count: countOf(ids.length) }));
    return {
      move(ray, free) {
        if (drag !== d) return;
        d.ray = ray;
        d.free = free;
        pump(d);
      },
      drop(ray, free) {
        if (drag === d) void put(d, ray, free);
      },
      cancel() {
        endDrag(d);
      },
    };
  },
});
