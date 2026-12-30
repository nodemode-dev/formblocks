import { onCameraMove, setMenuPort, type MenuAt } from '../view/click-hub';
import { viewExtras } from '../view/extras';
import { commands } from './commands';
import { anyDialogOpen } from './dialogs';
import { docStore } from './doc-store';
import { freeze, frozenItems, unfreeze } from './freeze';
import { hiddenItems } from './hud';
import { hideToolOn, setHideTool } from './hide-tool';
import { peeking } from './join-tool';
import { MENU_PAD } from './menu-fit';
import { closeRowMenu, openRowMenu, rule, type RowAction } from './row-menu';
import { runCommand } from './run';
import { onShellMounted, type ShellHosts } from './shell';
import { showPanel } from './dock-panels';
import { HS } from './hide-strings';
import { S, fill } from './strings';
import { TL } from './tool-strings';

const T = HS.contextMenu;
const F = TL.freeze;
const SETTLE_MS = 2000;
const VIEWS = ['iso', 'front', 'back', 'left', 'right', 'top', 'bottom'];

let hosts: ShellHosts | null = null;
let pending: Promise<void> = Promise.resolve();

const sameSet = (a: string[], b: string[]): boolean => a.length === b.length && a.every((id) => b.includes(id));

function settled(ids: string[]): Promise<void> {
  if (sameSet(docStore.state.selection, ids)) return Promise.resolve();
  return new Promise((done) => {
    let off = (): void => undefined;
    const timer = window.setTimeout(() => { off(); done(); }, SETTLE_MS);
    off = docStore.onChange(() => {
      if (!sameSet(docStore.state.selection, ids)) return;
      window.clearTimeout(timer);
      off();
      done();
    });
  });
}

const titled = (id: string, fallback: string): string => commands.get(id)?.title ?? fallback;

function windowAction(id: string, label: string, icon: string, enabled = true): RowAction {
  const c = commands.get(id);
  return { id, label: label || (c?.title ?? id), icon, keys: c?.keys, hint: c?.summary, enabled: enabled && !!c, run: () => { void pending.then(() => { commands.run(id); }); } };
}

function engineAction(id: string, label: string, icon: string, keys: string | undefined, hint: string, run: () => Promise<unknown>, enabled = true): RowAction {
  return { id, label, icon, keys, hint, enabled, run: () => { void pending.then(run); } };
}

function showDetails(): void {
  if (document.documentElement.dataset.clear === 'on') commands.run('view.clear');
  showPanel('details');
  const box = hosts?.details;
  box?.scrollIntoView({ block: 'nearest' });
  box?.querySelector<HTMLElement>('input, button, [tabindex="0"]')?.focus();
}

function thaw(frozen: string | null): RowAction[] {
  if (!frozen) return [];
  return [
    { id: 'unfreeze', label: F.one, icon: 'unfreeze', hint: F.say, run: () => unfreeze([frozen]) },
    rule('thaw'),
  ];
}

function partActions(clicked: string, ids: string[]): RowAction[] {
  const one = docStore.placements.get(clicked);
  const list: RowAction[] = [
    windowAction('edit.copy', '', 'copy'),
    windowAction('edit.cut', '', 'split'),
    windowAction('edit.paste', T.pasteHere, 'paste'),
    windowAction('edit.duplicate', '', 'duplicate'),
    windowAction('edit.duplicateInPlace', '', 'duplicate'),
    windowAction('edit.mirror', '', 'mirror'),
    rule('hide'),
    engineAction('delete', titled('edit.delete', T.del), 'delete', commands.get('edit.delete')?.keys, T.delHint, () => runCommand('part.delete', { ids })),
    engineAction('hide', titled('edit.hide', T.hide), 'hidePart', commands.get('edit.hide')?.keys, T.hideHint, () => runCommand('part.hide', { ids })),
    engineAction('hideOthers', titled('edit.hideOthers', T.hideOthers), 'isolate', commands.get('edit.hideOthers')?.keys, T.hideOthersHint, () => runCommand('part.hide_others', { ids })),
    { id: 'freeze', label: titled('edit.freeze', F.cmd.title), icon: 'freeze', keys: commands.get('edit.freeze')?.keys, hint: F.cmd.summary, run: () => { void pending.then(() => freeze(ids)); } },
    rule('select'),
    engineAction('attached', titled('select.attached', T.attached), 'group', undefined, T.attachedHint, () => runCommand('select.attached', { ids })),
    engineAction('partColour', titled('select.samePartColour', T.partColour), 'brick', undefined, T.partColourHint, () => runCommand('select.by_part_colour', { ids })),
    engineAction('takeColour', T.takeColour, 'pickColour', undefined, T.takeColourHint, () => runCommand('colours.current', { colour: one?.colour ?? 16 }), !!one),
    windowAction('edit.glow', '', 'glow'),
    windowAction('edit.materials', '', 'material'),
    rule('tools'),
    windowAction('edit.pivotTool', '', 'turn'),
    windowAction('edit.movePivot', '', 'pivotMove'),
    windowAction('edit.pivotReset', '', 'pivot'),
    windowAction('edit.joinTool', '', 'join'),
    windowAction('build.arrayTool', '', 'array'),
    windowAction('build.stackTool', '', 'stack'),
    windowAction('build.chainTool', '', 'chain'),
    rule('details'),
    { id: 'details', label: T.details, icon: 'details', hint: T.detailsHint, run: () => { void pending.then(showDetails); } },
  ];
  if (ids.length === 1 && one?.use) list.push(windowAction('submodel.enterSelected', T.enter, 'submodel'));
  return list;
}

function emptyActions(): RowAction[] {
  const hidden = hiddenItems();
  const frozen = frozenItems();
  const list: RowAction[] = [
    windowAction('edit.paste', T.pasteHere, 'paste'),
    engineAction('showAll', hidden ? fill(T.showAll, { n: hidden }) : titled('edit.showAll', T.showAllHint), 'showPart', commands.get('edit.showAll')?.keys, T.showAllHint, () => runCommand('part.show'), hidden > 0),
    { id: 'unfreezeAll', label: frozen ? fill(F.count, { n: frozen }) : titled('edit.unfreezeAll', F.all.title), icon: 'unfreeze', keys: commands.get('edit.unfreezeAll')?.keys, hint: F.all.summary, enabled: frozen > 0, run: () => unfreeze() },
    windowAction('select.all', '', 'select'),
    rule('views'),
    windowAction('view.fit', '', 'fit'),
    ...VIEWS.map((v) => windowAction(`view.${v}`, '', 'cube')),
    rule('show'),
    { id: 'hideTool', label: hideToolOn() ? T.hideToolOff : T.hideTool, icon: 'hidePart', keys: commands.get('edit.hideTool')?.keys, hint: commands.get('edit.hideTool')?.summary, run: () => setHideTool(!hideToolOn()) },
    { ...windowAction('view.connectorRings', '', 'join'), on: peeking() },
  ];
  if (docStore.state.editing.length > 1) list.push(windowAction('submodel.leaveLevel', '', 'submodel'));
  return list;
}

function open(at: MenuAt): void {
  const clicked = at.id && docStore.placements.get(at.id) ? at.id : null;
  const frozen = thaw(at.frozen ?? null);
  if (!clicked) {
    pending = Promise.resolve();
    openRowMenu([...frozen, ...emptyActions()], { x: at.clientX, y: at.clientY }, at.from, T.label);
    return;
  }
  const now = docStore.state.selection;
  const ids = now.includes(clicked) ? [...now] : [clicked];
  pending = now.includes(clicked) ? Promise.resolve() : runCommand('select.set', { ids }).then(() => settled(ids));
  const label = ids.length === 1 ? T.labelOne : fill(T.labelMany, { n: ids.length });
  openRowMenu([...frozen, ...partActions(clicked, ids)], { x: at.clientX, y: at.clientY }, at.from, label);
}

let shownLabel = '';

function openMarked(at: MenuAt): void {
  open(at);
  shownLabel = document.querySelector<HTMLElement>('.ui-row-menu')?.getAttribute('aria-label') ?? '';
}

export function openSelectionMenu(from: HTMLElement): void {
  const last = docStore.state.selection.at(-1);
  if (!last) return;
  const r = from.getBoundingClientRect();
  openMarked({ id: last, clientX: r.left, clientY: r.bottom + MENU_PAD, from });
}

function dismiss(): void {
  const node = document.querySelector<HTMLElement>('.ui-row-menu');
  if (node && !node.hidden && shownLabel && node.getAttribute('aria-label') === shownLabel) closeRowMenu(false);
}

setMenuPort(openMarked);
onCameraMove(dismiss);
document.addEventListener('wheel', (e) => { if (!(e.target instanceof Node && document.querySelector('.ui-row-menu')?.contains(e.target))) dismiss(); }, true);

function fromKeys(): boolean {
  const v = hosts?.viewport;
  const canvas = v?.querySelector<HTMLElement>('.fb-view-canvas');
  if (!v || !canvas) return false;
  const r = canvas.getBoundingClientRect();
  const sel = docStore.state.selection;
  const spot = sel.length ? viewExtras()?.screenOf(sel) ?? null : null;
  openMarked({ id: sel.length ? sel[0] ?? null : null, clientX: r.left + (spot ? spot.x : r.width / 2), clientY: r.top + (spot ? spot.y : r.height / 2), from: canvas });
  return true;
}

const keysHere = (): boolean => {
  if (anyDialogOpen() || !hosts) return false;
  const at = document.activeElement;
  return !at || at === document.body || hosts.main.contains(at);
};

commands.add({ id: 'view.contextMenu', title: T.cmd.title, summary: T.cmd.summary, group: S.group.view, icon: 'menu', keys: 'ContextMenu', also: ['Shift+F10'], enabled: keysHere, run: () => { fromKeys(); } });

onShellMounted((ctx) => { hosts = ctx.hosts; });
