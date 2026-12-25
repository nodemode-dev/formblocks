import { settings } from '../../io/settings';
import { ACROSS, DOWN, type At, type Spot } from '../../view/spot';
import { readSpace, type PanelSpace } from '../dock-panels/layout';
import { store, stored } from '../dom';
import { WORKSPACES, type WorkspaceId } from '../workspace-commands';

export const SHOWS = ['rail', 'bar', 'cube', 'layouts', 'display', 'angle', 'stick', 'touch', 'strip', 'status'] as const;
export type Show = typeof SHOWS[number];
export const WINDOWS = ['desktop', 'tablet_wide', 'tablet_tall', 'phone_wide', 'phone_tall'] as const;
export type WindowKind = typeof WINDOWS[number];
export const VIEW_ITEMS = ['bar', 'cube', 'left', 'right', 'stick', 'move', 'turn', 'views', 'angle'] as const;
export type ViewItem = typeof VIEW_ITEMS[number];
export type Spots = Partial<Record<ViewItem, Spot>>;
export interface ViewButtons { places: Partial<Record<WindowKind, Spots>>; opacity: number }
export const OPACITY_LEAST = 30;
export type Look = 'icons' | 'names' | 'large';
export interface Button { run: string; name?: string; icon?: string }
export interface MyPanel { id: string; name: string; icon: string; look: Look; buttons: Button[]; parts: string[]; colours: number[]; note: string }
export interface Rail { side: 'left' | 'right'; names: boolean; tools: Button[]; off: string[] }
export interface Arrangement { base: WorkspaceId; space: PanelSpace | null; off: Show[]; rail: Rail | null }
export interface Saved extends Arrangement { id: string; name: string }
export interface MySpaces { saved: Saved[]; on: string; own: Arrangement | null }
export interface Mine { my_panels: MyPanel[]; tool_rail: Rail | null; view_shows: Partial<Record<WorkspaceId, Show[]>>; view_buttons: ViewButtons; my_workspaces: MySpaces }
export type Part = keyof Mine;

export const DIVIDER = '-';
export const PANELS_MOST = 40;
export const SAVED_MOST = 24;
export const NAME_MOST = 40;
export const BUTTONS_MOST = 80;
export const TILES_MOST = 120;
export const NOTE_MOST = 4000;
export const RAIL_MOST = 60;

const MIRROR = 'formblocks.mine';
const PARTS: Part[] = ['my_panels', 'tool_rail', 'view_shows', 'view_buttons', 'my_workspaces'];
const SAVE_MS = 250;
const RUN = /^(window|engine):[A-Za-z0-9_.-]{1,80}$/;
const ID = /^[a-z0-9]{1,24}$/;

const firsts = (): Mine => ({ my_panels: [], tool_rail: null, view_shows: {}, view_buttons: { places: {}, opacity: 100 }, my_workspaces: { saved: [], on: '', own: null } });
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const rows = (v: unknown, most: number): unknown[] => (Array.isArray(v) ? v.slice(0, most) : []);
const word = (v: unknown, most: number): string => (typeof v === 'string' ? v.slice(0, most) : '');

function readButtons(v: unknown, most: number, divider: boolean): Button[] {
  const seen = new Set<string>();
  return rows(v, most).flatMap((raw) => {
    const b = obj(raw);
    const run = word(b.run, 90);
    if (divider && run === DIVIDER) return [{ run }];
    if (!RUN.test(run) || seen.has(run)) return [];
    seen.add(run);
    const name = word(b.name, NAME_MOST).trim();
    const icon = word(b.icon, 40);
    return [{ run, ...(name ? { name } : {}), ...(icon ? { icon } : {}) }];
  });
}

function readPanels(v: unknown): MyPanel[] {
  const ids = new Set<string>();
  return rows(v, PANELS_MOST).flatMap((raw) => {
    const p = obj(raw);
    const id = word(p.id, 24);
    if (!ID.test(id) || ids.has(id)) return [];
    ids.add(id);
    return [{
      id,
      name: word(p.name, NAME_MOST).trim() || id,
      icon: word(p.icon, 40) || 'customPanel',
      look: p.look === 'icons' || p.look === 'large' ? p.look : 'names',
      buttons: readButtons(p.buttons, BUTTONS_MOST, false),
      parts: [...new Set(rows(p.parts, TILES_MOST).filter((x): x is string => typeof x === 'string' && x !== ''))],
      colours: [...new Set(rows(p.colours, TILES_MOST).filter((x): x is number => Number.isInteger(x) && (x as number) >= 0))],
      note: word(p.note, NOTE_MOST),
    }];
  });
}

function readRail(v: unknown): Rail | null {
  if (!v || typeof v !== 'object') return null;
  const r = obj(v);
  return { side: r.side === 'right' ? 'right' : 'left', names: r.names !== false, tools: readButtons(r.tools, RAIL_MOST, true), off: rows(r.off, RAIL_MOST).filter((x): x is string => typeof x === 'string' && RUN.test(x)) };
}

const readOff = (v: unknown): Show[] => SHOWS.filter((s) => rows(v, SHOWS.length).includes(s));

function readArrangement(v: unknown): Arrangement | null {
  const a = obj(v);
  const base = WORKSPACES.find((w) => w === a.base);
  if (!base) return null;
  return { base, space: a.space && typeof a.space === 'object' ? readSpace(a.space) : null, off: readOff(a.off), rail: readRail(a.rail) };
}

function readSpaces(v: unknown): MySpaces {
  const s = obj(v);
  const ids = new Set<string>();
  const saved = rows(s.saved, SAVED_MOST).flatMap((raw): Saved[] => {
    const a = readArrangement(raw);
    const id = word(obj(raw).id, 24);
    if (!a || !ID.test(id) || ids.has(id)) return [];
    ids.add(id);
    return [{ id, name: word(obj(raw).name, NAME_MOST).trim() || id, ...a }];
  });
  const own = readArrangement(s.own);
  const on = word(s.on, 24);
  return own && ids.has(on) ? { saved, on, own } : { saved, on: '', own: null };
}

function readShows(v: unknown): Mine['view_shows'] {
  const s = obj(v);
  return Object.fromEntries(WORKSPACES.filter((w) => Array.isArray(s[w])).map((w) => [w, readOff(s[w])]));
}

const SPOTS = new Set<string>(DOWN.flatMap((d) => ACROSS.map((a) => `${d}${a}`)));

function readButtonPlaces(v: unknown): ViewButtons {
  const b = obj(v);
  const places: ViewButtons['places'] = {};
  for (const w of WINDOWS) {
    const given = obj(obj(b.places)[w]);
    const spots: Spots = {};
    for (const i of VIEW_ITEMS) {
      const s = obj(given[i]);
      if (SPOTS.has(String(s.at)) && Number.isInteger(s.x) && Number.isInteger(s.y)) spots[i] = { at: s.at as At, x: s.x as number, y: s.y as number };
    }
    if (Object.keys(spots).length) places[w] = spots;
  }
  return { places, opacity: Number.isInteger(b.opacity) ? Math.min(100, Math.max(OPACITY_LEAST, b.opacity as number)) : 100 };
}

function read(raw: unknown): Mine {
  const r = obj(raw);
  return { my_panels: readPanels(r.my_panels), tool_rail: readRail(r.tool_rail), view_shows: readShows(r.view_shows), view_buttons: readButtonPlaces(r.view_buttons), my_workspaces: readSpaces(r.my_workspaces) };
}

function mirrored(): Mine {
  try { return read(JSON.parse(stored(MIRROR) ?? '{}')); } catch { return firsts(); }
}

let now = mirrored();
let synced = false;
let sending = 0;
let timer = 0;
const waiting = new Set<Part>();
const askers = new Set<(changed: Set<Part>) => void>();
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export const mine = <P extends Part>(part: P): Mine[P] => now[part];
export const copyOf = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
export const freshId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(36).padStart(2, '0')).join('');

export function onMine(fn: (changed: Set<Part>) => void): void { askers.add(fn); }

function tell(changed: Set<Part>): void { for (const fn of askers) fn(changed); }

function send(): void {
  window.clearTimeout(timer);
  timer = 0;
  if (!synced || !waiting.size) return;
  const change = Object.fromEntries([...waiting].map((p) => [p, now[p]]));
  waiting.clear();
  sending += 1;
  void settings.set(change).finally(() => { sending -= 1; });
}

export function setMine(change: Partial<Mine>): void {
  const next = read({ ...now, ...change });
  const changed = new Set(PARTS.filter((p) => !same(next[p], now[p])));
  if (!changed.size) return;
  now = next;
  store(MIRROR, JSON.stringify(now));
  for (const p of changed) waiting.add(p);
  window.clearTimeout(timer);
  timer = window.setTimeout(send, SAVE_MS);
  tell(changed);
}

export async function flushMine(): Promise<void> {
  if (!waiting.size) return;
  const change = Object.fromEntries([...waiting].map((p) => [p, now[p]]));
  waiting.clear();
  window.clearTimeout(timer);
  sending += 1;
  try { await settings.set(change); } finally { sending -= 1; }
}

settings.onChange((s) => {
  const theirs = read(s);
  const first = !synced;
  synced = true;
  if (first && same(theirs, firsts()) && !same(now, firsts())) {
    for (const p of PARTS) waiting.add(p);
    send();
    return;
  }
  if (waiting.size || sending) { if (first) send(); return; }
  const changed = new Set(PARTS.filter((p) => !same(theirs[p], now[p])));
  if (!changed.size) return;
  now = theirs;
  store(MIRROR, JSON.stringify(now));
  tell(changed);
});

document.addEventListener('visibilitychange', () => { if (document.hidden) send(); });
