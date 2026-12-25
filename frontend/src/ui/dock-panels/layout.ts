import { WORKSPACES, type WorkspaceId } from '../workspace-commands';

export type PanelSide = 'left' | 'right' | 'bottom';
export type PanelSize = number | string;
export interface PanelHome { workspace: WorkspaceId | 'all'; side: PanelSide; order: number; group?: string }
export interface FloatBox { x: number; y: number; w: number; h: number }
export interface PanelGroup { id: string; tabs: string[]; on: string; size: number | null; closed: boolean; box?: FloatBox }
export interface PanelColumn { groups: PanelGroup[]; icons: boolean }
export interface PanelSpace { left: PanelColumn; right: PanelColumn; bottom: PanelColumn; floats: PanelGroup[]; hidden: string[] }
export type PanelLayouts = Partial<Record<WorkspaceId, PanelSpace>> & { locked?: boolean };
export type PanelPlace = PanelSide | 'float';
export type PanelTarget =
  | { kind: 'column'; side: PanelSide; before: string | null }
  | { kind: 'tab'; group: string; before: string | null }
  | { kind: 'float'; box: FloatBox };

export const SIDES: PanelSide[] = ['left', 'right', 'bottom'];
export const FLOAT_MIN = { w: 200, h: 120 };
const NAME = /^[A-Za-z0-9_.:-]{1,64}$/;
const MOST = 60;
const FAR = 10000;

const column = (): PanelColumn => ({ groups: [], icons: false });
export const emptySpace = (): PanelSpace => ({ left: column(), right: column(), bottom: column(), floats: [], hidden: [] });
export const copySpace = (s: PanelSpace): PanelSpace => JSON.parse(JSON.stringify(s)) as PanelSpace;

const whole = (v: unknown, low: number, high: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high ? Math.round(v) : null);
const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && NAME.test(x)).slice(0, MOST) : []);

export function readSpace(raw: unknown): PanelSpace {
  const out = emptySpace();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const ids = new Set<string>();
  const panels = new Set<string>();
  const group = (given: unknown, floating: boolean): PanelGroup | null => {
    if (!given || typeof given !== 'object') return null;
    const g = given as Record<string, unknown>;
    const tabs = names(g.tabs).filter((t) => !panels.has(t));
    if (typeof g.id !== 'string' || !NAME.test(g.id) || ids.has(g.id) || !tabs.length) return null;
    ids.add(g.id);
    for (const t of tabs) panels.add(t);
    const made: PanelGroup = { id: g.id, tabs, on: typeof g.on === 'string' && tabs.includes(g.on) ? g.on : '', size: whole(g.size, 1, 4000), closed: g.closed === true };
    if (!floating) return made;
    const b = (g.box ?? {}) as Record<string, unknown>;
    made.box = { x: whole(b.x, 0, FAR) ?? 80, y: whole(b.y, 0, FAR) ?? 40, w: whole(b.w, FLOAT_MIN.w, FAR) ?? 300, h: whole(b.h, FLOAT_MIN.h, FAR) ?? 360 };
    return made;
  };
  const list = (v: unknown, floating: boolean): PanelGroup[] => (Array.isArray(v) ? v.slice(0, MOST).map((g) => group(g, floating)).filter((g): g is PanelGroup => g !== null) : []);
  for (const side of SIDES) {
    const c = (r[side] ?? {}) as Record<string, unknown>;
    out[side] = { groups: list(c.groups, false), icons: c.icons === true };
  }
  out.floats = list(r.floats, true);
  out.hidden = [...new Set(names(r.hidden))];
  return out;
}

export function readLayouts(raw: unknown): PanelLayouts {
  const out: PanelLayouts = {};
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  for (const id of WORKSPACES) if (r[id] && typeof r[id] === 'object') out[id] = readSpace(r[id]);
  if (r.locked === true) out.locked = true;
  return out;
}

export const allGroups = (s: PanelSpace): PanelGroup[] => [...SIDES.flatMap((side) => s[side].groups), ...s.floats];
export const groupById = (s: PanelSpace, id: string): PanelGroup | undefined => allGroups(s).find((g) => g.id === id);
export const groupOf = (s: PanelSpace, panel: string): PanelGroup | undefined => allGroups(s).find((g) => g.tabs.includes(panel));

export function placeOf(s: PanelSpace, group: string): PanelPlace | null {
  for (const side of SIDES) if (s[side].groups.some((g) => g.id === group)) return side;
  return s.floats.some((g) => g.id === group) ? 'float' : null;
}

export function freshId(s: PanelSpace, wanted: string): string {
  const taken = new Set(allGroups(s).map((g) => g.id));
  let id = wanted;
  for (let n = 2; taken.has(id); n += 1) id = `${wanted}-${n}`;
  return id;
}

function pull(s: PanelSpace, group: string): PanelGroup | undefined {
  for (const list of [...SIDES.map((side) => s[side].groups), s.floats]) {
    const at = list.findIndex((g) => g.id === group);
    if (at >= 0) return list.splice(at, 1)[0];
  }
  return undefined;
}

function put<T>(list: T[], item: T, before: number): void { list.splice(before < 0 ? list.length : before, 0, item); }

export function moveGroup(s: PanelSpace, id: string, to: PanelTarget): void {
  if ((to.kind === 'tab' && to.group === id) || (to.kind === 'column' && to.before === id)) return;
  const g = pull(s, id);
  if (!g) return;
  delete g.box;
  if (to.kind === 'float') { s.floats.push({ ...g, box: to.box }); return; }
  if (to.kind === 'column') { put(s[to.side].groups, g, s[to.side].groups.findIndex((x) => x.id === to.before)); return; }
  const into = groupById(s, to.group);
  if (!into) { s.right.groups.push(g); return; }
  const at = to.before === null ? -1 : into.tabs.indexOf(to.before);
  into.tabs.splice(at < 0 ? into.tabs.length : at, 0, ...g.tabs);
  into.on = g.on || g.tabs[0] || into.on;
  into.closed = false;
}

export function movePanel(s: PanelSpace, panel: string, to: PanelTarget): void {
  const from = groupOf(s, panel);
  if (!from) return;
  if (from.tabs.length === 1) { moveGroup(s, from.id, to); return; }
  if (to.kind === 'tab' && to.group === from.id) {
    if (to.before === panel) return;
    from.tabs.splice(from.tabs.indexOf(panel), 1);
    put(from.tabs, panel, to.before === null ? -1 : from.tabs.indexOf(to.before));
    from.on = panel;
    return;
  }
  const at = from.tabs.indexOf(panel);
  from.tabs.splice(at, 1);
  if (from.on === panel) from.on = from.tabs[Math.min(at, from.tabs.length - 1)] ?? '';
  const id = freshId(s, panel);
  s.floats.push({ id, tabs: [panel], on: panel, size: null, closed: false });
  moveGroup(s, id, to);
}

export function placeHome(s: PanelSpace, panel: string, homes: (id: string) => PanelHome | undefined): void {
  const home = homes(panel);
  if (!home) return;
  const col = s[home.side].groups;
  const before = (id: string): boolean => (homes(id)?.order ?? -1) > home.order;
  const mate = home.group ? col.find((g) => g.tabs.some((t) => homes(t)?.group === home.group)) : undefined;
  if (mate) { put(mate.tabs, panel, mate.tabs.findIndex(before)); return; }
  const lead = (g: PanelGroup): boolean => g.tabs.every(before);
  put(col, { id: freshId(s, home.group ?? panel), tabs: [panel], on: '', size: null, closed: false }, col.findIndex(lead));
}

export function forget(s: PanelSpace, panel: string): void {
  const g = groupOf(s, panel);
  s.hidden = s.hidden.filter((h) => h !== panel);
  if (!g) return;
  g.tabs = g.tabs.filter((t) => t !== panel);
  if (g.on === panel) g.on = '';
  if (!g.tabs.length) pull(s, g.id);
}
