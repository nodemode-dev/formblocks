import { onCameraMove, setMenuPort, type MenuAt } from '../view/click-hub';
import { viewExtras } from '../view/extras';
import { commands } from './commands';
import { anyDialogOpen } from './dialogs';
import { docStore } from './doc-store';
import { hiddenItems } from './hud';
import { hideToolOn, setHideTool } from './hide-tool';
import { peeking } from './join-tool';
import { closeRowMenu, openRowMenu, rule, type RowAction } from './row-menu';
import { runCommand } from './run';
import { onShellMounted, type ShellHosts } from './shell';
import { openSection } from './splits';
import { HS } from './hide-strings';
import { S, fill } from './strings';

const T = HS.contextMenu;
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
  openSection('details');
  const box = hosts?.details;
  box?.scrollIntoView({ block: 'nearest' });
  box?.querySelector<HTMLElement>('input, button, [tabindex="0"]')?.focus();
}

function partActions(clicked: string, ids: string[]): RowAction[] {
  const one = docStore.placements.get(clicked);
  const list: RowAction[] = [
    windowAction('edit.copy', '', 'duplicate'),
    windowAction('edit.cut', '', 'delete'),
    windowAction('edit.paste', T.pasteHere, 'duplicate'),
    windowAction('edit.duplicate', '', 'duplicate'),
    windowAction('edit.duplicateInPlace', '', 'duplicate'),
    windowAction('edit.mirror', '', 'duplicate'),
    rule('hide'),
    engineAction('delete', titled('edit.delete', T.del), 'delete', commands.get('edit.delete')?.keys, T.delHint, () => runCommand('part.delete', { ids })),
    engineAction('hide', titled('edit.hide', T.hide), 'eyeOff', commands.get('edit.hide')?.keys, T.hideHint, () => runCommand('part.hide', { ids })),
    engineAction('hideOthers', titled('edit.hideOthers', T.hideOthers), 'eyeOff', commands.get('edit.hideOthers')?.keys, T.hideOthersHint, () => runCommand('part.hide_others', { ids })),
    rule('select'),
    engineAction('attached', titled('select.attached', T.attached), 'brick', undefined, T.attachedHint, () => runCommand('select.attached', { ids })),
    engineAction('partColour', titled('select.samePartColour', T.partColour), 'brick', undefined, T.partColourHint, () => runCommand('select.by_part_colour', { ids })),
    engineAction('takeColour', T.takeColour, 'palette', undefined, T.takeColourHint, () => runCommand('colours.current', { colour: one?.colour ?? 16 }), !!one),
    rule('tools'),
    windowAction('edit.pivotTool', '', 'pivot'),
    windowAction('edit.pivotReset', '', 'pivot'),
    windowAction('edit.joinTool', '', 'join'),
    windowAction('build.arrayTool', '', 'build'),
    windowAction('build.stackTool', '', 'build'),
    windowAction('build.chainTool', '', 'build'),
    rule('details'),
    { id: 'details', label: T.details, icon: 'info', hint: T.detailsHint, run: () => { void pending.then(showDetails); } },
  ];
  if (ids.length === 1 && one?.use) list.push(windowAction('submodel.enterSelected', T.enter, 'submodel'));
  return list;
}

function emptyActions(): RowAction[] {
  const hidden = hiddenItems();
  const list: RowAction[] = [
    windowAction('edit.paste', T.pasteHere, 'duplicate'),
    engineAction('showAll', hidden ? fill(T.showAll, { n: hidden }) : titled('edit.showAll', T.showAllHint), 'eye', commands.get('edit.showAll')?.keys, T.showAllHint, () => runCommand('part.show'), hidden > 0),
    windowAction('select.all', '', 'brick'),
    rule('views'),
    windowAction('view.fit', '', 'fit'),
    ...VIEWS.map((v) => windowAction(`view.${v}`, '', 'brick')),
    rule('show'),
    { id: 'hideTool', label: hideToolOn() ? T.hideToolOff : T.hideTool, icon: 'eyeOff', keys: commands.get('edit.hideTool')?.keys, hint: commands.get('edit.hideTool')?.summary, run: () => setHideTool(!hideToolOn()) },
    { ...windowAction('view.connectorRings', '', 'join'), on: peeking() },
  ];
  if (docStore.state.editing.length > 1) list.push(windowAction('submodel.leaveLevel', '', 'submodel'));
  return list;
}

function open(at: MenuAt): void {
  const clicked = at.id && docStore.placements.get(at.id) ? at.id : null;
  if (!clicked) {
    pending = Promise.resolve();
    openRowMenu(emptyActions(), { x: at.clientX, y: at.clientY }, at.from, T.label);
    return;
  }
  const now = docStore.state.selection;
  const ids = now.includes(clicked) ? [...now] : [clicked];
  pending = now.includes(clicked) ? Promise.resolve() : runCommand('select.set', { ids }).then(() => settled(ids));
  const label = ids.length === 1 ? T.labelOne : fill(T.labelMany, { n: ids.length });
  openRowMenu(partActions(clicked, ids), { x: at.clientX, y: at.clientY }, at.from, label);
}

let shownLabel = '';

function openMarked(at: MenuAt): void {
  open(at);
  shownLabel = document.querySelector<HTMLElement>('.ui-row-menu')?.getAttribute('aria-label') ?? '';
}

function dismiss(): void {
  const node = document.querySelector<HTMLElement>('.ui-row-menu');
  if (node && !node.hidden && shownLabel && node.getAttribute('aria-label') === shownLabel) closeRowMenu(false);
}

setMenuPort(openMarked);
onCameraMove(dismiss);
document.addEventListener('wheel', (e) => { if (!(e.target instanceof Node && document.querySelector('.ui-row-menu')?.contains(e.target))) dismiss(); }, true);
window.addEventListener('resize', dismiss);
document.addEventListener('contextmenu', (e) => {
  const t = e.target instanceof Node ? e.target : null;
  if (t && (hosts?.main.contains(t) || document.querySelector('.ui-row-menu')?.contains(t))) e.preventDefault();
});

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
