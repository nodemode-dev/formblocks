import { LOOK_EVENT } from '../app-look';
import { commands } from '../commands';
import { onPanels, panelLayouts, panelSpace, setPanelSpace } from '../dock-panels';
import type { PanelGroup, PanelSpace } from '../dock-panels/layout';
import { notice, noticeAction } from '../notice';
import { onShellMounted } from '../shell';
import { S, fill } from '../strings';
import { bindWorkspaces } from '../workspace-commands';
import { onWorkspace, openWorkspace, workspace, WORKSPACE_ICONS, type WorkspaceId } from '../workspaces';
import { askText } from './ask';
import { offIn, onShows, setOff } from './shows';
import { copyOf, freshId, mine, NAME_MOST, onMine, SAVED_MOST, setMine, type Arrangement, type MySpaces, type Saved } from './store';
import { MP } from './strings';

const T = MP.spaces;
const listed = new Set<string>();
const watchers = new Set<() => void>();
let switching = false;

export const savedSpaces = (): Saved[] => mine('my_workspaces').saved;
export const openSpace = (): Saved | null => { const { saved, on } = mine('my_workspaces'); return saved.find((s) => s.id === on) ?? null; };
export function onSpaces(fn: () => void): void { watchers.add(fn); }
const tell = (): void => { for (const fn of watchers) fn(); };

const capture = (base: WorkspaceId): Arrangement => ({ base, space: panelSpace(base), off: offIn(base), rail: copyOf(mine('tool_rail')) });
const captureOwn = (base: WorkspaceId): Arrangement => ({ ...capture(base), space: panelLayouts()[base] ?? null });
const keep = (change: Partial<MySpaces>): void => setMine({ my_workspaces: { ...mine('my_workspaces'), ...change } });

function wear(a: Arrangement): void {
  setMine({ tool_rail: copyOf(a.rail) });
  setOff(a.off, a.base);
  setPanelSpace(a.space ? copyOf(a.space) : null, a.base);
}

function during(run: () => void): void {
  const was = switching;
  switching = true;
  try { run(); } finally { switching = was; }
}

function leave(): void {
  const { on, own } = mine('my_workspaces');
  if (!on || !own) return;
  during(() => {
    keep({ on: '', own: null });
    wear(own);
  });
}

export function chooseSpace(id: string): void {
  const next = savedSpaces().find((s) => s.id === id);
  if (!next) return;
  during(() => {
    const now = mine('my_workspaces');
    if (now.own && now.own.base !== next.base) leave();
    const own = mine('my_workspaces').own ?? captureOwn(next.base);
    keep({ on: id, own });
    wear(next);
    openWorkspace(next.base);
  });
}

const plainGroups = (s: PanelSpace, list: PanelGroup[]): unknown[] => list.flatMap((g) => {
  const tabs = g.tabs.filter((t) => !s.hidden.includes(t));
  return tabs.length ? [[tabs, g.size, g.closed, g.box ?? null]] : [];
});

const mark = (a: Arrangement): string => {
  const s = a.space;
  return JSON.stringify([s ? [plainGroups(s, s.left.groups), s.left.icons, plainGroups(s, s.right.groups), s.right.icons, plainGroups(s, s.bottom.groups), plainGroups(s, s.floats)] : null, a.off, a.rail]);
};

export function spaceChanged(): boolean {
  const s = openSpace();
  return !!s && mark(capture(s.base)) !== mark(s);
}

export function updateSpace(): void {
  const s = openSpace();
  if (!s) return;
  keep({ saved: savedSpaces().map((x) => (x.id === s.id ? { ...x, ...capture(s.base) } : x)) });
  notice(fill(T.saved, { name: s.name }), 'ok');
}

const named = (name: string): Saved | undefined => savedSpaces().find((s) => s.name.toLowerCase() === name.toLowerCase());

export async function saveSpaceAs(): Promise<void> {
  const name = await askText({ title: T.saveTitle, label: MP.panel.name, button: T.saveButton, note: T.note, value: openSpace()?.name ?? '', most: NAME_MOST, warn: (v) => (named(v) ? `${T.taken} ${T.replaces}` : '') });
  if (!name) return;
  const base = workspace();
  const twin = named(name);
  if (!twin && savedSpaces().length >= SAVED_MOST) { notice(T.full, 'error'); return; }
  const made: Saved = { id: twin?.id ?? freshId(), name: twin?.name ?? name, ...capture(base) };
  const own = mine('my_workspaces').own ?? captureOwn(base);
  keep({ saved: twin ? savedSpaces().map((s) => (s.id === twin.id ? made : s)) : [...savedSpaces(), made], on: made.id, own });
  notice(fill(T.saved, { name: made.name }), 'ok');
}

export function renameSpace(id: string, name: string): void {
  const next = name.trim().slice(0, NAME_MOST);
  const twin = named(next);
  if (!next || (twin && twin.id !== id)) {
    if (twin) notice(T.taken, 'error');
    tell();
    return;
  }
  keep({ saved: savedSpaces().map((s) => (s.id === id ? { ...s, name: next } : s)) });
}

export function removeSpace(id: string): void {
  const all = savedSpaces();
  const at = all.findIndex((s) => s.id === id);
  const was = all[at];
  if (!was) return;
  if (openSpace()?.id === id) leave();
  keep({ saved: savedSpaces().filter((s) => s.id !== id) });
  noticeAction(fill(T.gone, { name: was.name }), { label: MP.panel.back, run: () => { const now = savedSpaces(); if (!now.some((s) => s.id === id)) keep({ saved: [...now.slice(0, at), was, ...now.slice(at)] }); } });
}

export function moveSpace(id: string, to: number): void {
  const all = [...savedSpaces()];
  const at = all.findIndex((s) => s.id === id);
  if (at < 0) return;
  all.splice(to, 0, ...all.splice(at, 1));
  keep({ saved: all });
}

const commandId = (id: string): string => `workspace.mine.${id}`;

let shown = '';

function sync(): void {
  const all = savedSpaces();
  for (const id of listed) if (!all.some((s) => s.id === id)) { listed.delete(id); commands.remove(commandId(id)); }
  for (const s of all) {
    if (commands.get(commandId(s.id))?.title === s.name) continue;
    listed.add(s.id);
    commands.add({ id: commandId(s.id), title: s.name, summary: T.show, icon: WORKSPACE_ICONS[s.base], group: S.group.view, checked: () => openSpace()?.id === s.id, run: () => chooseSpace(s.id) });
  }
  const now = openSpace()?.name ?? '';
  tell();
  if (now === shown) return;
  shown = now;
  document.dispatchEvent(new Event(LOOK_EVENT));
}

commands.add(
  { id: 'workspace.saveAs', title: T.save.title, summary: T.save.summary, icon: 'workspaceSave', group: S.group.window, run: () => { void saveSpaceAs(); } },
  { id: 'workspace.update', title: T.update.title, summary: T.update.summary, icon: 'save', group: S.group.window, enabled: spaceChanged, run: updateSpace },
);

sync();
onMine((changed) => { if (changed.has('my_workspaces')) sync(); });
bindWorkspaces((id) => {
  leave();
  openWorkspace(id);
}, workspace);
onWorkspace((id) => { const own = mine('my_workspaces').own; if (!switching && own && own.base !== id) leave(); });
onShellMounted(() => { const own = mine('my_workspaces').own; if (own && own.base !== workspace()) leave(); });
onPanels(tell);
onShows(tell);
