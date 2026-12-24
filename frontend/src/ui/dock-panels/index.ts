import { commands } from '../commands';
import { store } from '../dom';
import { onShellMounted } from '../shell';
import { S } from '../strings';
import { onFirstShow, openWorkspace, showSide, sidesAreDrawers, workspace, type WorkspaceId } from '../workspaces';
import './actions';
import './drag';
import { addBuildPanels } from './build';
import { groupOf, placeOf, type PanelGroup, type PanelLayouts, type PanelSpace } from './layout';
import { addSpec, allSpecs, change, dropSpec, isLocked, livesIn, resetSpace, setLocked, snapshot, specOf, spaceOf, useLayouts, type PanelSpec } from './state';
import { DP } from './strings';
import { apply, columnsAreDrawers, dropPane, inIcons, later, markOpened, panelVisible, setFly } from './view';

export type { FloatBox, PanelColumn, PanelGroup, PanelHome, PanelLayouts, PanelSide, PanelSpace } from './layout';
export type { PanelSpec } from './state';
export { onPanels, onPanelShown, panelOn, panelVisible } from './view';
export { onPanelMenu } from './actions';

const claimed = new Set<WorkspaceId>();

export function registerPanel(spec: PanelSpec): void {
  addSpec(spec);
  const ws = spec.home.workspace;
  if (ws !== 'all' && ws !== 'build' && !claimed.has(ws)) {
    claimed.add(ws);
    onShellMounted(() => onFirstShow(ws, () => later()));
  }
  addCommand(spec);
  later();
}

export function unregisterPanel(id: string): void {
  dropSpec(id);
  dropPane(id);
  commands.remove(`panel.${id}`);
}

export function renamePanel(id: string, title: string, icon: string): void {
  const spec = specOf(id);
  if (!spec || (spec.title === title && spec.icon === icon)) return;
  Object.assign(spec, { title, icon });
  addCommand(spec);
  later();
}

function addCommand(spec: PanelSpec): void {
  commands.add({
    id: `panel.${spec.id}`, title: spec.title, summary: DP.show, icon: spec.icon, group: S.group.window,
    listed: () => { const now = specOf(spec.id); return !!now && livesIn(now, workspace()); },
    checked: () => panelVisible(spec.id),
    run: () => { if (panelVisible(spec.id)) hidePanel(spec.id); else showPanel(spec.id); },
  });
}

export function showPanel(id: string): void {
  const spec = specOf(id);
  if (!spec) return;
  if (!livesIn(spec, workspace())) openWorkspace(spec.home.workspace as WorkspaceId);
  const g = groupOf(spaceOf(), id);
  if (!g) return;
  const at = placeOf(spaceOf(), g.id);
  markOpened(g.id);
  if (document.documentElement.dataset.clear === 'on' && !sidesAreDrawers()) {
    document.documentElement.dataset.clear = 'off';
    store('formblocks.clearView', 'off');
  }
  const flown = at !== 'float' && at !== null && inIcons(at);
  change((s) => {
    const own = groupOf(s, id) as PanelGroup;
    s.hidden = s.hidden.filter((h) => h !== id);
    if (own.tabs.length > 1) own.on = id;
    if (!flown) own.closed = false;
    if (at === 'float') s.floats.push(...s.floats.splice(s.floats.indexOf(own), 1));
  });
  if (flown) setFly({ side: at, group: g.id });
  else if (at !== 'float' && at !== 'bottom' && at !== null && columnsAreDrawers()) showSide(at);
}

export function hidePanel(id: string): void {
  if (!specOf(id)) return;
  change((s) => { if (!s.hidden.includes(id)) s.hidden.push(id); });
}

export const panelsHere = (): Array<{ id: string; title: string; hidden: boolean }> =>
  allSpecs().filter((x) => livesIn(x, workspace())).map((x) => ({ id: x.id, title: x.title, hidden: spaceOf().hidden.includes(x.id) }));
export const panelLayouts = (): PanelLayouts => snapshot();
export const panelSpace = (ws: WorkspaceId = workspace()): PanelSpace => JSON.parse(JSON.stringify(spaceOf(ws))) as PanelSpace;
export function setPanelLayouts(all: PanelLayouts): void { useLayouts(all); }
export function setPanelSpace(space: PanelSpace | null, ws: WorkspaceId = workspace()): void {
  const all = snapshot();
  if (space) all[ws] = space;
  else delete all[ws];
  setFly(null);
  useLayouts(all);
}
export { isLocked as panelsLocked, setLocked as lockPanels };

commands.add(
  { id: 'view.panelsLock', title: DP.lock.title, summary: DP.lock.summary, icon: 'layoutLock', group: S.group.window, checked: isLocked, run: () => setLocked(!isLocked()) },
  { id: 'view.layout_reset', title: DP.reset.title, summary: DP.reset.summary, icon: 'layoutReset', group: S.group.window, run: () => { setFly(null); resetSpace(); commands.run('view.panelWidthsReset'); } },
);

onShellMounted(({ hosts }) => {
  addBuildPanels(hosts);
  for (const spec of allSpecs()) if (!commands.get(`panel.${spec.id}`)) addCommand(spec);
  apply();
});
