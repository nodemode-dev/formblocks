import { api, type Pose, type Ray } from '../io/api';
import { currentColour, onCurrentColour } from './current-colour';
import { store, stored } from './dom';
import { onViewportPointer, setPicking, showGhost } from './model-view';
import { notice, noticeError } from './notice';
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

const KEEP = 'formblocks.keepHolding';

export const keepHolding = (): boolean => stored(KEEP) !== 'off';

export function setKeepHolding(on: boolean): void { store(KEEP, on ? 'on' : 'off'); }

export const holding = (): boolean => held !== null;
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
  held = { part, colour, rotation: IDENTITY.slice(), token: ++serial };
  free = null;
  lastAt = null;
  blocked = false;
  setPicking(true);
  notice(fill(S.place.holding, { part: part.replace(/\.dat$/i, '') }));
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
}

export function turnHeld(axis: Axis, turns: number): void {
  if (!held) return;
  held.rotation = times(quarter(axis, turns * SCENE_SENSE[axis]), held.rotation);
  held.token = ++serial;
  free = null;
  if (lastRay) aim(lastRay);
}

export async function drop(): Promise<void> {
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
