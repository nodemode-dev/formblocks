import { api, call, type Pose, type Ray } from '../io/api';
import { GRID_LDU, roundsTo, settings } from '../io/settings';
import { setDropPort } from '../view/click-hub';
import { handleAxes, handlesOn, onHandles, setHandles, setMovePort } from '../view/move-hub';
import { setDragPort, setHoldingCopies, showDragGhosts, type DragGhost } from '../view/drag-hub';
import { byFinger } from '../view/touch-hub';
import { PART_DRAG_TYPE } from './palette/tile';
import { pivotStepChanged, previewTurn, setDialState, setPivotMove, setPivotSteps, setPointPick, setTurnPort, showDial, type DialAxis } from '../view/turn-hub';
import { commands, keyLabel } from './commands';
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
let fresh = false;
const pickListeners = new Set<(part: string | null) => void>();
const where = new Set<(at: number[] | null) => void>();
let told = '';
const tell = (text: string): void => { told = text; notice(text); };

const KEEP = 'formblocks.keepHolding';

export const keepHolding = (): boolean => stored(KEEP) !== 'off';

export function setKeepHolding(on: boolean): void { store(KEEP, on ? 'on' : 'off'); }

export const holding = (): boolean => held !== null || drag?.hold === true || pasting !== null;
export const heldPart = (): string | null => held?.part ?? null;

export interface HoldNow { kind: 'part' | 'copies' | 'drag'; part: string | null; colour: number | null; count: number; aimed: boolean; blocked: boolean }

export function holdNow(): HoldNow | null {
  if (held) return { kind: 'part', part: held.part, colour: held.colour, count: 1, aimed: free !== null, blocked };
  if (pasting) return { kind: 'copies', part: null, colour: null, count: pasting.count, aimed: pasting.shown !== null, blocked: pasting.blocked };
  if (drag) return { kind: drag.hold ? 'copies' : 'drag', part: null, colour: null, count: drag.ids.length, aimed: drag.shown !== null, blocked: drag.blocked };
  return null;
}

export function onPick(fn: (part: string | null) => void): void { pickListeners.add(fn); }

export function onPointerPlace(fn: (at: number[] | null) => void): void { where.add(fn); }

function quarter(axis: Axis, turns: number): number[] {
  const t = ((turns % 4) + 4) % 4;
  const whole = Number.isInteger(t);
  const c = whole ? [1, 0, -1, 0][t] ?? 1 : Math.cos((t * Math.PI) / 2);
  const s = whole ? [0, 1, 0, -1][t] ?? 0 : Math.sin((t * Math.PI) / 2);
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

let pickTaker: ((part: string, colour: number) => boolean) | null = null;

export function setPickTaker(fn: ((part: string, colour: number) => boolean) | null): void {
  pickTaker = fn;
}

export const heldPick = (): { part: string; colour: number } | null => (held ? { part: held.part, colour: held.colour } : null);

export function pick(part: string, colour = currentColour()): void {
  if (!pickTaker?.(part, colour)) pickUp(part, colour);
}

export function pickUp(part: string, colour = currentColour()): void {
  if (drag?.hold) endDrag(drag);
  if (pasting) endPaste(pasting);
  held = { part, colour, rotation: IDENTITY.slice(), token: ++serial };
  free = null;
  lastAt = null;
  lastRay = null;
  blocked = false;
  fresh = true;
  setPicking(true);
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
  if (pasting) {
    if (pasting.ray) await dropPaste(pasting, pasting.ray);
    return;
  }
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

const sameRay = (a: Ray, b: Ray): boolean => [...a.origin, ...a.dir].every((v, i) => Math.abs(v - ([...b.origin, ...b.dir][i] ?? NaN)) < 1e-6);

async function dropAt(ray: Ray): Promise<void> {
  const token = held?.token;
  lastRay = ray;
  if (!free || !sameRay(free.ray, ray)) {
    queued = null;
    while (busy) await new Promise((r) => window.setTimeout(r, 8));
    if (held?.token !== token) return;
    await ask(ray);
    if (held?.token !== token) return;
    if (byFinger() && !blocked && free?.ray !== ray) return;
  }
  await drop();
}

/** Lets go of a part that was carried into the view: one is placed where it stands, and nothing stays held. */
export async function dropCarried(): Promise<void> {
  const token = held?.token;
  if (lastRay && token !== undefined) await dropAt(lastRay);
  cancelPick();
}

/** The keys belong to a held part from the moment it is over the view, not to the list it was taken from. */
function takeKeys(): void {
  fresh = false;
  const from = document.activeElement;
  if (from instanceof HTMLElement && from !== document.body) from.blur();
}

onViewportPointer((ray, phase) => {
  if (drag?.hold) { steerHold(drag, ray, phase); return true; }
  if (!held) return false;
  if (fresh) takeKeys();
  if (phase === 'cancel') { cancelPick(); return true; }
  if (phase === 'commit') void dropAt(ray);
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
  const left = c.before !== null && c.before.editing.join('/') !== docStore.state.editing.join('/');
  if (pasting && (c.reset || left)) endPaste(pasting);
  if (!d) return;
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
  paintDial();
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
  if (turnPaste(axis, turns)) return true;
  const d = drag;
  if (!d) return false;
  d.rotation = times(quarter(axis, turns * SCENE_SENSE[axis]), d.rotation);
  d.turned = true;
  d.token = ++serial;
  if (d.ray) pump(d);
  return true;
}

export function cancelDrag(): boolean {
  if (pasting) { endPaste(pasting); return true; }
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

export function holdCopies(from?: string[]): boolean {
  if (pasting) endPaste(pasting);
  const ids = (from ?? docStore.state.selection).filter((id) => docStore.placements.get(id)?.use === false);
  const grab = ids[0];
  const grabbed = grab ? docStore.placements.get(grab) : undefined;
  if (held || drag || !grab || !grabbed) return false;
  drag = { grab, ids, copy: true, hold: true, rotation: sceneRotation(grabbed.matrix), turned: false, token: ++serial, ray: null, press: null, held: null, free: false, blocked: false, show: showDragGhosts, shown: null, busy: null, queued: false };
  setHoldingCopies(true);
  setPicking(true);
  paintDial();
  return true;
}

interface PasteMove { id: string; part: string; colour: number; position: number[]; rotation: number[] }
interface PasteAnswer { blocked: boolean; lead: string; marks?: number[][]; moves: PasteMove[]; ldraw: Pose | null }

interface Pasting {
  text: string;
  count: number;
  rotation: number[] | null;
  turned: boolean;
  ray: Ray | null;
  token: number;
  busy: boolean;
  queued: boolean;
  blocked: boolean;
  shown: DragGhost[] | null;
}

let pasting: Pasting | null = null;

export const pastingNow = (): boolean => pasting !== null;

function pasteBody(p: Pasting, ray: Ray): Record<string, unknown> {
  return { text: p.text, ray, ...(p.turned && p.rotation ? { rotation: p.rotation } : {}) };
}

async function askPaste(p: Pasting): Promise<void> {
  const ray = p.ray;
  if (!ray) return;
  const token = p.token;
  p.busy = true;
  try {
    const answer = await call<PasteAnswer>('POST', '/api/place/paste', pasteBody(p, ray));
    if (pasting !== p || p.token !== token) return;
    p.blocked = answer.blocked;
    const lead = answer.moves.find((m) => m.id === answer.lead);
    if (!p.turned && lead) p.rotation = lead.rotation;
    if (answer.blocked && p.shown) p.shown = p.shown.map((g) => ({ ...g, blocked: true, marks: [] }));
    else if (answer.moves.length) p.shown = answer.moves.map((m) => ({ id: m.id, part: m.part, colour: m.colour, position: m.position, rotation: m.rotation, blocked: answer.blocked, marks: m.id === answer.lead ? answer.marks ?? [] : [] }));
    if (p.shown) showDragGhosts(p.shown);
    for (const fn of where) fn(answer.ldraw?.position ?? null);
  } catch (err) {
    if (pasting === p) { noticeError(err); endPaste(p); }
  } finally {
    p.busy = false;
    if (p.queued && pasting === p) { p.queued = false; void askPaste(p); }
  }
}

function aimPaste(p: Pasting, ray: Ray): void {
  p.ray = ray;
  if (p.busy) p.queued = true;
  else void askPaste(p);
}

function endPaste(p: Pasting): void {
  if (pasting !== p) return;
  pasting = null;
  p.token = ++serial;
  showDragGhosts(null);
  setHoldingCopies(false);
  setPicking(false);
  paintDial();
  for (const fn of where) fn(null);
  noticeOver(told);
}

async function dropPaste(p: Pasting, ray: Ray): Promise<void> {
  p.ray = ray;
  while (p.busy) await new Promise((r) => window.setTimeout(r, 16));
  if (pasting !== p) return;
  await askPaste(p);
  if (pasting !== p) return;
  if (p.blocked) { notice(S.place.blocked, 'error'); return; }
  const params = { text: p.text, origin: ray.origin, direction: ray.dir, ...(p.turned && p.rotation ? { rotation: p.rotation } : {}) };
  const changed = settled();
  if (await runCommand('clipboard.paste', params)) await changed;
  if (pasting !== p) return;
  if (!keepHolding()) { endPaste(p); return; }
  p.token = ++serial;
  aimPaste(p, ray);
}

export function holdPaste(text: string, count: number): void {
  if (held) cancelPick();
  if (drag) endDrag(drag);
  if (pasting) endPaste(pasting);
  pasting = { text, count, rotation: null, turned: false, ray: null, token: ++serial, busy: false, queued: false, blocked: false, shown: null };
  setHoldingCopies(true);
  setPicking(true);
  paintDial();
}

function turnPaste(axis: Axis, turns: number): boolean {
  const p = pasting;
  if (!p) return false;
  if (!p.rotation) return true;
  p.rotation = times(quarter(axis, turns * SCENE_SENSE[axis]), p.rotation);
  p.turned = true;
  p.token = ++serial;
  if (p.ray) aimPaste(p, p.ray);
  return true;
}

onViewportPointer((ray, phase) => {
  const p = pasting;
  if (!p) return false;
  lastRay = ray;
  if (phase === 'cancel') endPaste(p);
  else if (phase === 'commit') void dropPaste(p, ray);
  else aimPaste(p, ray);
  return true;
});

const HANDLE_AXES: Array<{ name: string; ldraw: number[] }> = [
  { name: 'X', ldraw: [1, 0, 0] },
  { name: 'Y', ldraw: [0, -1, 0] },
  { name: 'Z', ldraw: [0, 0, -1] },
];
const HANDLE_SIGNS = [1, -1, -1];

function handleLdraw(): number[][] {
  const rel = settings.value['transform_space'] === 'relative';
  return HANDLE_AXES.map((h, i) => {
    const a = rel ? pivot?.axes.find((x) => x.name === h.name.toLowerCase())?.axis : undefined;
    return a && a.length === 3 ? a.map((v) => v * (HANDLE_SIGNS[i] ?? 1) + 0) : h.ldraw;
  });
}

setMovePort({
  begin(handle) {
    const p = pivot;
    const frame = handleLdraw();
    const axes = handleAxes(handle).map((i) => (HANDLE_AXES[i] ? { name: HANDLE_AXES[i].name, ldraw: frame[i] ?? HANDLE_AXES[i].ldraw } : undefined)).filter((a) => a !== undefined);
    if (!p || !axes.length || turning || held || drag || pasting) return null;
    const ids = p.ids.slice();
    const grid = GRID_LDU[settings.value.grid_step];
    const steps = handleAxes(handle).map((i) => roundsTo(settings.value.grid_step, i === 1 ? grid.up : grid.across));
    let along = axes.map(() => 0);
    return {
      ids,
      move(raw) {
        along = axes.map((_, k) => Math.round((raw[k] ?? 0) / (steps[k] ?? 1)) * (steps[k] ?? 1) + 0);
        const [a, b] = axes;
        if (a && b) tell(fill(S.edit.handlePlane, { count: countOf(ids.length), a: along[0] ?? 0, b: along[1] ?? 0, first: a.name, second: b.name }));
        else if (a) tell(fill(S.edit.handleMoving, { count: countOf(ids.length), n: along[0] ?? 0, axis: a.name }));
        return along;
      },
      async drop() {
        noticeOver(told);
        if (!along.some((v) => v)) return;
        const delta = [0, 0, 0];
        axes.forEach((axis, k) => axis.ldraw.forEach((v, i) => { delta[i] = (delta[i] ?? 0) + v * (along[k] ?? 0) + 0; }));
        const changed = settled();
        if (await runCommand('part.move', { ids, delta })) await changed;
      },
      cancel() {
        noticeOver(told);
      },
    };
  },
});

setDropPort({
  type: PART_DRAG_TYPE,
  place(part, ray) {
    if (held || drag || pasting) return;
    void runCommand('part.place_at_ray', { part, colour: currentColour(), origin: ray.origin, direction: ray.dir });
  },
});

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
    paintDial();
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

export const ANGLE_STEPS = [90, 45, 22.5, 15, 5, 1];

export function angleStep(): number {
  const v = Number(settings.value['angle_step']);
  return ANGLE_STEPS.includes(v) ? v : 90;
}

interface PivotAxis { name: string; axis: number[]; scene: number[]; joint?: string }
interface Pivot { ids: string[]; kind: string; about: number[]; scene: number[]; axes: PivotAxis[]; reach: number; kept?: boolean }
interface TurnAnswer { blocked: boolean; lifted: number; up: number[]; limits?: string[]; overlaps?: Array<{ b: string }> }
type TurnStop = 'overlap' | 'ground' | 'limit';

const stopOf = (a: TurnAnswer): TurnStop => (a.limits?.length ? 'limit' : a.overlaps?.length && a.overlaps.every((o) => o.b === 'ground') ? 'ground' : 'overlap');

interface Turning {
  ids: string[];
  axis: PivotAxis;
  about: number[];
  point: number[];
  shown: number;
  good: number;
  up: number[];
  blocked: boolean;
  stop?: TurnStop;
  asking: number | null;
  queued: number | null;
  token: number;
}

let tool = false;
let aiming = false;
let pivot: Pivot | null = null;
let pivotToken = 0;
let turning: Turning | null = null;
const NO_LIFT = [0, 0, 0];

export const pivotTool = (): boolean => tool;
export const pivotAiming = (): boolean => aiming;
export const pivotKept = (): boolean => pivot?.kept === true;

function dialAxes(p: Pivot): PivotAxis[] {
  if (p.kind === 'ball') return p.axes.map((a) => ({ ...a, joint: `ball-${a.name}` }));
  if (p.kind !== 'centre' || tool || handlesOn()) return p.axes;
  return p.axes.filter((a) => a.name === 'y');
}

function paintDial(): void {
  const p = pivot;
  if (!p || held || drag || pasting) {
    showDial(null);
    for (const fn of pivotWatch) fn();
    return;
  }
  const axes: DialAxis[] = aiming ? [] : dialAxes(p).map((a) => ({ name: a.name, axis: a.scene }));
  const frame = handleLdraw().map((v) => [v[0] ?? 0, -(v[1] ?? 0) + 0, -(v[2] ?? 0) + 0]);
  showDial({ point: p.scene, axes, reach: p.reach, frame, shift: aiming || (tool && !handlesOn()) });
  for (const fn of pivotWatch) fn();
}

const pivotWatch = new Set<() => void>();
const placeWatch = new Set<(at: number[]) => void>();

/** Where the pivot is while the pivot tool moves it, and where it was left. */
export function onPivotPlace(fn: (at: number[]) => void): void { placeWatch.add(fn); }

export function onPivotShown(fn: () => void): void { pivotWatch.add(fn); }

export function pivotShown(): { ids: string[]; about: number[] } | null {
  const last = pivot?.ids[pivot.ids.length - 1];
  return pivot && last && docStore.state.selection.includes(last) && !held && !drag && !pasting ? { ids: pivot.ids, about: pivot.about } : null;
}

export function setPivotAt(at: number[]): boolean {
  if (!pivot || turning || held || drag || pasting) return false;
  void askPivotTo(at);
  return true;
}

const toLdraw = (p: number[]): number[] => [Math.round((p[0] ?? 0) * 1000) / 1000 + 0, -Math.round((p[1] ?? 0) * 1000) / 1000 + 0, -Math.round((p[2] ?? 0) * 1000) / 1000 + 0];

setPivotSteps(() => {
  const g = settings.value.grid_step;
  const ldu = GRID_LDU[g];
  return { across: roundsTo(g, ldu.across), up: roundsTo(g, ldu.up) };
}, (s) => {
  const [x, y, z] = toLdraw(s.point);
  if (aiming) { for (const fn of placeWatch) fn(toLdraw(s.point)); return; }
  const grid = keyLabel(commands.get('grid.next')?.keys);
  const name = s.axis === null ? '' : (HANDLE_AXES[s.axis]?.name ?? '');
  tell(s.axis === null ? fill(S.turn.shiftFree, { x: x ?? 0, y: y ?? 0, z: z ?? 0, step: s.step, grid }) : fill(S.turn.shiftAlong, { n: Math.round(s.along * 1000) / 1000 + 0, axis: name, step: s.step, x: x ?? 0, y: y ?? 0, z: z ?? 0, grid }));
});

async function askPivot(): Promise<void> {
  const ids = docStore.state.selection.filter((id) => docStore.placements.get(id)?.hidden === false);
  const token = ++pivotToken;
  if (!ids.length) {
    pivot = null;
    paintDial();
    return;
  }
  try {
    const answer = await api.run('part.pivot', { ids });
    if (token !== pivotToken || turning) return;
    pivot = answer.result as Pivot;
  } catch {
    if (token !== pivotToken) return;
    pivot = null;
  }
  paintDial();
}

onHandles((on) => {
  lastRing = null;
  if (on) aimPivot(false);
  paintDial();
});

const aimWatch = new Set<(on: boolean) => void>();

export function onPivotAiming(fn: (on: boolean) => void): void { aimWatch.add(fn); }

export function aimPivot(on: boolean): void {
  if (on === aiming) return;
  if (on) togglePivotTool(false);
  aiming = on;
  if (on && handlesOn()) setHandles(false);
  else paintDial();
  for (const fn of aimWatch) fn(on);
}

export function togglePivotTool(on = !tool): void {
  if (on === tool) return;
  if (on) aimPivot(false);
  tool = on;
  lastRing = null;
  if (!on && pivot?.kind === 'point') void askPivot();
  else paintDial();
}

async function askPivotAt(ray: Ray): Promise<void> {
  const ids = pivot?.ids ?? [];
  const token = ++pivotToken;
  try {
    const answer = await api.run('part.pivot', { ids, origin: ray.origin, direction: ray.dir });
    if (token !== pivotToken || turning) return;
    const found = answer.result as Pivot & { on?: string };
    pivot = found;
    paintDial();
    if (found.on !== undefined) await askPivotTo(found.about);
  } catch {
    if (token === pivotToken) void askPivot();
  }
}

async function askPivotTo(at: number[]): Promise<void> {
  const ids = pivot?.ids ?? [];
  if (!ids.length) return;
  if (pivot) {
    pivot = { ...pivot, kept: true, about: at, scene: [at[0] ?? 0, -(at[1] ?? 0) + 0, -(at[2] ?? 0) + 0] };
    paintDial();
  }
  if (!(await runCommand('part.pivot_set', { ids, at }))) void askPivot();
  else if (aiming) for (const fn of placeWatch) fn(at);
  else tell(fill(S.turn.moved, { x: at[0] ?? 0, y: at[1] ?? 0, z: at[2] ?? 0 }));
}

setPivotMove((point) => {
  if (!pivot || turning || held || drag || pasting) return false;
  if (point) void askPivotTo([point[0] ?? 0, -(point[1] ?? 0) + 0, -(point[2] ?? 0) + 0]);
  return true;
});

setPointPick((ray) => {
  if (!(tool || aiming) || !pivot || turning || held || drag) return false;
  void askPivotAt(ray);
  return true;
});

docStore.onChange((c) => {
  if (turning) return;
  const chosen = docStore.state.selection;
  const was = c.before?.selection ?? [];
  const same = chosen.length === was.length && chosen.every((id, i) => id === was[i]);
  const moved = chosen.some((id) => c.touched.has(id) || c.removed.has(id));
  if (c.reset || moved || !same) void askPivot();
});

onPick(() => paintDial());

let spaceNow = settings.value['transform_space'];
let gridNow = settings.value.grid_step;
settings.onChange((v) => {
  if (v.grid_step !== gridNow) {
    gridNow = v.grid_step;
    pivotStepChanged();
  }
  if (v['transform_space'] === spaceNow) return;
  spaceNow = v['transform_space'];
  if (!turning) void askPivot();
});

function showTurn(t: Turning, degrees: number, up: number[]): void {
  previewTurn({ ids: t.ids, axis: t.axis.scene, point: t.point, degrees, up });
  setDialState({ up, blocked: t.blocked });
  for (const fn of angleWatch) fn(degrees);
  const words = { count: countOf(t.ids.length), angle: Math.round(degrees * 100) / 100, axis: S.turn.word(t.axis) };
  tell(fill(t.blocked ? S.turn.stopped[t.stop ?? 'overlap'] : S.turn.turning, words));
}

let lastRing: number | null = null;
const angleWatch = new Set<(degrees: number | null) => void>();

export function onTurnAngle(fn: (degrees: number | null) => void): void { angleWatch.add(fn); }

function typedAxis(): PivotAxis | null {
  const p = pivot;
  if (!p) return null;
  const axes = dialAxes(p);
  return (lastRing !== null ? axes[lastRing] : undefined) ?? axes.find((a) => a.name === 'y') ?? axes[0] ?? null;
}

export function typedAxisName(): string {
  const a = typedAxis();
  return a ? S.turn.word(a) : '';
}

export async function typeTurn(degrees: number): Promise<boolean> {
  const p = pivot;
  const axis = typedAxis();
  if (!p || !axis || turning || held || drag || pasting) return false;
  if (Math.abs(degrees % 360) < 1e-9) return true;
  return runCommand('part.rotate', { ids: p.ids, axis_vector: axis.axis, angle: degrees, about: p.about });
}

async function askTurn(t: Turning, degrees: number): Promise<void> {
  t.asking = degrees;
  try {
    const answer = await call<TurnAnswer>('POST', '/api/place/turn', { ids: t.ids, axis: t.axis.axis, angle: degrees, about: t.about });
    if (turning !== t || t.shown !== degrees) return;
    if (!answer.blocked) {
      t.good = degrees;
      t.up = answer.up;
    }
    t.blocked = answer.blocked;
    if (answer.blocked) t.stop = stopOf(answer);
    showTurn(t, t.good, t.up);
  } catch (err) {
    if (turning === t) { noticeError(err); endTurn(t); }
  } finally {
    t.asking = null;
    const next = t.queued;
    t.queued = null;
    if (next !== null && turning === t) void askTurn(t, next);
  }
}

function endTurn(t: Turning): void {
  if (turning !== t) return;
  turning = null;
  t.token = ++serial;
  previewTurn(null);
  setDialState(null);
  for (const fn of angleWatch) fn(null);
  noticeOver(told);
  void askPivot();
}

async function putTurn(t: Turning): Promise<void> {
  while (t.asking !== null || t.queued !== null) await new Promise((r) => window.setTimeout(r, 16));
  if (turning !== t) return;
  const angle = t.good;
  if (Math.abs(angle % 360) < 1e-9) { endTurn(t); return; }
  if (t.blocked && t.shown !== t.good) notice(fill(S.turn.stopped[t.stop ?? 'overlap'], { count: countOf(t.ids.length), angle }), 'error');
  const changed = settled();
  if (await runCommand('part.rotate', { ids: t.ids, axis_vector: t.axis.axis, angle, about: t.about })) await changed;
  endTurn(t);
}

export function cancelTurn(): boolean {
  if (!turning) return false;
  endTurn(turning);
  return true;
}

setTurnPort({
  begin(ring) {
    const p = pivot;
    if (!p || turning || held || drag) return null;
    const axis = dialAxes(p)[ring];
    if (!axis) return null;
    lastRing = ring;
    const t: Turning = { ids: p.ids.slice(), axis, about: p.about, point: p.scene, shown: 0, good: 0, up: NO_LIFT, blocked: false, asking: null, queued: null, token: ++serial };
    turning = t;
    setDialState({ active: ring, blocked: false, up: NO_LIFT });
    showTurn(t, 0, NO_LIFT);
    return {
      move(raw, free) {
        if (turning !== t) return;
        const step = free ? 1 : angleStep();
        const degrees = Math.round(raw / step) * step + 0;
        if (degrees === t.shown) return;
        t.shown = degrees;
        if (!settings.value.overlap && t.axis.name !== 'hinge' && t.up.every((v) => v === 0)) showTurn(t, degrees, t.up);
        if (t.asking !== null) t.queued = degrees;
        else void askTurn(t, degrees);
      },
      drop() {
        void putTurn(t);
      },
      cancel() {
        endTurn(t);
      },
    };
  },
});
