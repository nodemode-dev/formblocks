import { settings } from '../../io/settings';
import { store, stored } from '../dom';
import { workspace, WORKSPACES, type WorkspaceId } from '../workspaces';
import { copySpace, emptySpace, forget, groupOf, placeHome, readLayouts, type PanelColumn, type PanelGroup, type PanelHome, type PanelLayouts, type PanelSize, type PanelSpace } from './layout';

export interface PanelSpec {
  id: string;
  title: string;
  icon: string;
  home: PanelHome;
  least?: PanelSize;
  first?: PanelSize;
  most?: PanelSize;
  step?: PanelSize;
  grows?: boolean;
  away?: boolean;
  eager?: boolean;
  named?: boolean;
  mount(host: HTMLElement): void;
  summary?: HTMLElement;
}

const MIRROR = 'formblocks.panels';
const SETTING = 'panel_layout';
const SAVE_MS = 400;
const OLD_HEAD = 28;

const specs = new Map<string, PanelSpec>();
const spaces = new Map<WorkspaceId, PanelSpace>();
const touched = new Set<WorkspaceId>();
const askers = new Set<() => void>();
let locked = false;
let saving = 0;
let synced = false;

const homesIn = (ws: WorkspaceId) => (id: string): PanelHome | undefined => {
  const home = specs.get(id)?.home;
  return home && ws === 'build' && home.side === 'bottom' ? { ...home, side: 'right' } : home;
};
export const specOf = (id: string): PanelSpec | undefined => specs.get(id);
export const allSpecs = (): PanelSpec[] => [...specs.values()];
export const livesIn = (spec: PanelSpec, ws: WorkspaceId): boolean => spec.home.workspace === 'all' || spec.home.workspace === ws;

function fromMirror(): PanelLayouts {
  try { return readLayouts(JSON.parse(stored(MIRROR) ?? '{}')); } catch { return {}; }
}

function adopt(all: PanelLayouts): void {
  touched.clear();
  locked = all.locked === true;
  for (const ws of WORKSPACES) {
    const given = all[ws];
    if (given) touched.add(ws);
    const s = given ? copySpace(given) : emptySpace();
    if (ws === 'build') s.right.groups.push(...s.bottom.groups.splice(0));
    for (const spec of specs.values()) settle(s, ws, spec);
    spaces.set(ws, s);
  }
}

function settle(s: PanelSpace, ws: WorkspaceId, spec: PanelSpec): void {
  if (!livesIn(spec, ws) || groupOf(s, spec.id)) return;
  placeHome(s, spec.id, homesIn(ws));
  if (spec.away) s.hidden.push(spec.id);
}

adopt(fromMirror());

export const spaceOf = (ws: WorkspaceId = workspace()): PanelSpace => spaces.get(ws) as PanelSpace;
export const isLocked = (): boolean => locked;
export const isHidden = (id: string, s: PanelSpace = spaceOf()): boolean => s.hidden.includes(id);

export const shownTabs = (s: PanelSpace, g: PanelGroup, ws: WorkspaceId = workspace()): string[] =>
  g.tabs.filter((t) => { const spec = specs.get(t); return !!spec && livesIn(spec, ws) && !s.hidden.includes(t); });

export const activeTab = (s: PanelSpace, g: PanelGroup, ws: WorkspaceId = workspace()): string => {
  const tabs = shownTabs(s, g, ws);
  return tabs.includes(g.on) ? g.on : tabs[0] ?? '';
};

export const shownGroups = (s: PanelSpace, col: PanelColumn, ws: WorkspaceId = workspace()): PanelGroup[] => col.groups.filter((g) => shownTabs(s, g, ws).length > 0);

export function onState(fn: () => void): void { askers.add(fn); }
export function changed(): void { for (const fn of askers) fn(); }

export function snapshot(): PanelLayouts {
  const out: PanelLayouts = {};
  for (const ws of WORKSPACES) if (touched.has(ws)) out[ws] = copySpace(spaceOf(ws));
  if (locked) out.locked = true;
  return out;
}

function keep(): void {
  const now = snapshot();
  store(MIRROR, JSON.stringify(now));
  if (!synced) return;
  window.clearTimeout(saving);
  saving = window.setTimeout(() => { void settings.set({ [SETTING]: now }); }, SAVE_MS);
}

export function change(fn: (s: PanelSpace) => void, ws: WorkspaceId = workspace()): void {
  const next = copySpace(spaceOf(ws));
  fn(next);
  if (JSON.stringify(next) !== JSON.stringify(spaceOf(ws))) {
    spaces.set(ws, next);
    touched.add(ws);
    keep();
  }
  changed();
}

export function setLocked(on: boolean): void {
  if (on === locked) return;
  locked = on;
  keep();
  changed();
}

export const goHome = (s: PanelSpace, id: string, ws: WorkspaceId = workspace()): void => {
  const away = s.hidden;
  forget(s, id);
  s.hidden = away;
  placeHome(s, id, homesIn(ws));
};

export function firstSpace(ws: WorkspaceId): PanelSpace {
  const s = emptySpace();
  for (const spec of specs.values()) settle(s, ws, spec);
  return s;
}

export function resetSpace(ws: WorkspaceId = workspace()): void {
  const s = firstSpace(ws);
  const old = spaceOf(ws);
  for (const g of [s.left, s.right, s.bottom].flatMap((c) => c.groups)) {
    const on = g.tabs.find((t) => groupOf(old, t)?.on === t);
    if (on && g.tabs.length > 1) g.on = on;
  }
  spaces.set(ws, s);
  touched.delete(ws);
  keep();
  changed();
}

export function useLayouts(all: PanelLayouts): void {
  adopt(readLayouts(all));
  keep();
  changed();
}

export function addSpec(spec: PanelSpec): void {
  specs.set(spec.id, spec);
  for (const ws of WORKSPACES) settle(spaceOf(ws), ws, spec);
}

export function dropSpec(id: string): void {
  if (!specs.delete(id)) return;
  for (const ws of WORKSPACES) forget(spaceOf(ws), id);
  keep();
  changed();
}

function oldColumn(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || touched.has('build')) return false;
  const r = raw as Record<string, unknown>;
  const s = copySpace(spaceOf('build'));
  const before = JSON.stringify(s);
  const closed = Array.isArray(r.closed) ? r.closed : [];
  for (const [name, panel] of [['colours', 'colours'], ['details', 'details'], ['tabs', 'model']] as const) {
    const g = groupOf(s, panel);
    if (!g) continue;
    const tall = r[name];
    if (typeof tall === 'number' && tall > OLD_HEAD * 2) g.size = Math.round(tall - OLD_HEAD);
    if (closed.includes(name)) g.closed = true;
  }
  const tab = r.tab === 'parts' ? 'partslist' : r.tab;
  const home = typeof tab === 'string' ? groupOf(s, tab) : undefined;
  if (home && tab !== home.tabs[0]) home.on = tab as string;
  if (JSON.stringify(s) === before) return false;
  spaces.set('build', s);
  touched.add('build');
  return true;
}

export function carryOver(): void {
  if (stored(MIRROR) !== null) return;
  const old = (key: string): number => Math.round(parseFloat(stored(key) ?? ''));
  let raw: unknown = { colours: old('formblocks.split.colours'), details: old('formblocks.split.details'), tab: stored('formblocks.rightTab') };
  try { raw = JSON.parse(stored('formblocks.rightColumn') ?? 'null') ?? raw; } catch { return; }
  if (oldColumn(raw)) store(MIRROR, JSON.stringify(snapshot()));
}

settings.onChange((s) => {
  if (synced) return;
  synced = true;
  const theirs = readLayouts(s[SETTING]);
  const ours = readLayouts(snapshot());
  const ready = document.body.classList.contains('app-ready');
  if (s[SETTING] == null) {
    if (stored(MIRROR) !== null || touched.size) keep();
    else if (oldColumn(s['right_column'])) { keep(); if (!ready) changed(); }
    return;
  }
  if (JSON.stringify(theirs) === JSON.stringify(ours)) return;
  store(MIRROR, JSON.stringify(theirs));
  if (ready) return;
  adopt(theirs);
  changed();
});
