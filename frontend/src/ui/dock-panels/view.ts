import { LOOK_EVENT } from '../app-look';
import { el, escapeHtml, patchList, q, setAttr, setClass, setHidden, setHtml, setText, setTitle } from '../dom';
import { icon } from '../icons';
import { settleRoving } from '../roving';
import { onShellMounted, type ShellHosts } from '../shell';
import { S, fill } from '../strings';
import { isField, revealField, typingIn, whenHandsOff } from '../typing';
import { W } from '../workspace-strings';
import { nameSide, onDrawer, onWorkspace, openDrawer, refreshAreas, sidesAreDrawers, workspace, workspaceHosts, WORKSPACES, type WorkspaceId } from '../workspaces';
import { edgeAt, elasticOf, fit, type FitItem, type Fitted } from './fit';
import { groupOf, placeOf, SIDES, type PanelGroup, type PanelSide, type PanelSize } from './layout';
import { orderNodes } from './move-node';
import { activeTab, allSpecs, change, isHidden, isLocked, livesIn, onState, shownGroups, shownTabs, spaceOf, specOf, type PanelSpec } from './state';
import { DP } from './strings';

export interface Box { ws: WorkspaceId; side: PanelSide; host: HTMLElement; node: HTMLElement; stack: HTMLElement; strip: HTMLElement; icons: HTMLElement }
interface GroupView { id: string; node: HTMLElement; split: HTMLElement; fold: HTMLElement; tabs: HTMLElement; act: HTMLElement; more: HTMLElement; body: HTMLElement }
interface PaneView { pane: HTMLElement; tab: HTMLButtonElement; mounted: boolean }
type Edge = NonNullable<ReturnType<typeof edgeAt>>;

const boxes = new Map<string, Box>();
const layers = new Map<WorkspaceId, HTMLElement>();
const groups = new Map<string, GroupView>();
const panes = new Map<string, PaneView>();
const edges = new Map<string, Edge>();
const watchers = new Set<() => void>();
const showers = new Set<(id: string) => void>();
const opened: string[] = [];
let shell: ShellHosts | null = null;
let fly: { side: PanelSide; group: string } | null = null;
let left: string | null = null;
let shownBefore = new Set<string>();
let queued = false;
let serial = 0;

const keyOf = (ws: WorkspaceId, id: string): string => `${ws}/${id}`;
export const boxOf = (side: PanelSide, ws: WorkspaceId = workspace()): Box | undefined => boxes.get(keyOf(ws, side));
export const layerOf = (ws: WorkspaceId = workspace()): HTMLElement | undefined => layers.get(ws);
export const groupView = (id: string, ws: WorkspaceId = workspace()): GroupView | undefined => groups.get(keyOf(ws, id));
export const paneView = (id: string): PaneView | undefined => panes.get(id);
export const rootNode = (): HTMLElement | null => shell?.root ?? null;
export const mainNode = (): HTMLElement | null => shell?.main ?? null;

export const columnsAreDrawers = sidesAreDrawers;
export const inIcons = (side: PanelSide): boolean => side !== 'bottom' && spaceOf()[side].icons && !columnsAreDrawers();

export function onPanels(fn: () => void): () => void {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}
export function onPanelShown(fn: (id: string) => void): void { showers.add(fn); }

export function panelOn(id: string): boolean {
  const spec = specOf(id);
  if (!spec) return false;
  const ws = spec.home.workspace === 'all' ? workspace() : spec.home.workspace;
  const s = spaceOf(ws);
  const g = groupOf(s, id);
  return !!g && activeTab(s, g, ws) === id;
}

export function panelVisible(id: string): boolean {
  const spec = specOf(id);
  if (!spec || !livesIn(spec, workspace()) || !panelOn(id)) return false;
  const g = groupOf(spaceOf(), id);
  const at = g && placeOf(spaceOf(), g.id);
  if (!g || !at || foldOf(g) !== 'open') return false;
  if (at === 'float') return getComputedStyle(layerOf() ?? document.body).visibility !== 'hidden';
  if (inIcons(at)) return fly?.group === g.id;
  if (at !== 'bottom' && columnsAreDrawers()) return openDrawer() === at;
  const host = boxOf(at)?.host;
  return !!host && getComputedStyle(host).visibility !== 'hidden';
}

const squeezed = new Set<string>();
export const foldOf = (g: PanelGroup): 'open' | 'closed' | 'squeezed' => (g.closed ? 'closed' : squeezed.has(keyOf(workspace(), g.id)) ? 'squeezed' : 'open');

export function groupName(g: PanelGroup): string {
  const tabs = shownTabs(spaceOf(), g);
  return specOf(activeTab(spaceOf(), g))?.title ?? specOf(tabs[0] ?? '')?.title ?? '';
}

function px(v: PanelSize | undefined, none: number): number {
  if (typeof v === 'number') return v;
  if (!v || !shell) return none;
  return parseFloat(getComputedStyle(shell.root).getPropertyValue(v)) || none;
}

const setStyle = (node: HTMLElement, prop: string, value: string): void => {
  if (node.style.getPropertyValue(prop) === value) return;
  if (value) node.style.setProperty(prop, value);
  else node.style.removeProperty(prop);
};

function makePane(spec: PanelSpec): PaneView {
  const have = panes.get(spec.id);
  if (have) return have;
  const name = escapeHtml(spec.title);
  const pane = el(`<div class="dp-pane" role="tabpanel" id="dp-pane-${spec.id}" aria-labelledby="dp-tab-${spec.id}"></div>`);
  const tab = el<HTMLButtonElement>(`<button class="dp-tab" type="button" id="dp-tab-${spec.id}" data-panel="${spec.id}"><span class="dp-tab-name">${name}</span></button>`);
  if (spec.summary) tab.append(spec.summary);
  if (spec.named) tab.dataset.noI18n = '';
  const made = { pane, tab, mounted: false };
  panes.set(spec.id, made);
  if (spec.eager) mountPane(spec, made);
  return made;
}

export function dropPane(id: string): void {
  const view = panes.get(id);
  view?.pane.remove();
  view?.tab.remove();
  panes.delete(id);
}

function mountPane(spec: PanelSpec, view: PaneView): void {
  if (view.mounted) return;
  view.mounted = true;
  try { spec.mount(view.pane); } catch (err) { console.error(err); }
}

function makeGroup(ws: WorkspaceId, id: string): GroupView {
  const key = keyOf(ws, id);
  const have = groups.get(key);
  if (have) return have;
  const body = `dp-body-${++serial}`;
  const node = el([
    `<section class="dp-group" data-group="${id}">`,
    `<div class="dp-split" role="separator" aria-orientation="horizontal" tabindex="0" title="${S.split.hint}" hidden></div>`,
    '<header class="dp-head">',
    `<button class="ui-icon-btn dp-fold" type="button" data-act="fold" aria-controls="${body}">${icon('chevronDown')}</button>`,
    '<div class="dp-tabs"></div>',
    '<button class="ui-icon-btn dp-act" type="button" hidden></button>',
    `<button class="ui-icon-btn dp-more" type="button" data-act="more" aria-haspopup="menu">${icon('more')}</button>`,
    '</header>',
    `<div class="dp-body" id="${body}"></div>`,
    '<div class="dp-corner" role="separator" tabindex="0" hidden></div>',
    '</section>',
  ].join(''));
  const made: GroupView = { id, node, split: q(node, '.dp-split'), fold: q(node, '.dp-fold'), tabs: q(node, '.dp-tabs'), act: q(node, '.dp-act'), more: q(node, '.dp-more'), body: q(node, '.dp-body') };
  groups.set(key, made);
  return made;
}

function paintGroup(v: GroupView, g: PanelGroup, at: PanelSide | 'float', first: boolean): void {
  const s = spaceOf();
  const tabs = shownTabs(s, g);
  const on = activeTab(s, g);
  const many = tabs.length > 1;
  const name = specOf(on)?.title ?? '';
  const all = g.tabs.map((t) => specOf(t)).filter((x): x is PanelSpec => !!x && livesIn(x, workspace()));
  const views = all.map(makePane);
  orderNodes(v.tabs, views.map((p) => p.tab));
  orderNodes(v.body, views.map((p) => p.pane));
  setHidden(v.node, !tabs.length);
  setAttr(v.node, 'aria-label', name);
  setAttr(v.node, 'data-at', at);
  setAttr(v.node, 'data-tabs', many ? 'many' : 'one');
  if (many) { setAttr(v.tabs, 'role', 'tablist'); setAttr(v.tabs, 'aria-label', tabs.map((t) => specOf(t)?.title).join(', ')); } else { v.tabs.removeAttribute('role'); v.tabs.removeAttribute('aria-label'); }
  all.forEach((spec, i) => {
    const { pane, tab } = views[i] as PaneView;
    const here = spec.id === on;
    if (spec.named) setText(q(tab, '.dp-tab-name'), spec.title);
    setHidden(tab, !tabs.includes(spec.id));
    setHidden(pane, !here);
    if (many) {
      setAttr(tab, 'role', 'tab');
      setAttr(tab, 'aria-selected', String(here));
      setAttr(tab, 'aria-controls', pane.id);
      tab.removeAttribute('aria-expanded');
    } else {
      tab.removeAttribute('role');
      tab.removeAttribute('aria-selected');
    }
  });
  settleRoving(tabs.map((t) => (panes.get(t) as PaneView).tab), panes.get(on)?.tab);
  setTitle(v.more, fill(DP.actions, { name }));
  setAttr(v.more, 'aria-label', fill(DP.actions, { name }));
  setHidden(v.fold, at === 'bottom');
  const act = at === 'float' ? ['dock', 'panelDock', DP.dock] : !first || at === 'bottom' ? null : columnsAreDrawers() ? ['shut', 'close', S.close] : !inIcons(at) ? ['icons', 'columnCollapse', DP.icons] : null;
  setHidden(v.act, !act);
  if (act) {
    const [what, glyph, label] = act as [string, string, string];
    v.act.dataset.act = what;
    setHtml(v.act, icon(glyph), glyph);
    setTitle(v.act, label);
    setAttr(v.act, 'aria-label', label);
  }
  setHidden(q(v.node, '.dp-corner'), at !== 'float' || g.closed);
  setAttr(q(v.node, '.dp-corner'), 'aria-label', fill(DP.size, { name }));
  setAttr(v.split, 'aria-label', fill(DP.height, { name }));
}

function paintFold(v: GroupView, g: PanelGroup, fold: 'open' | 'closed' | 'squeezed'): void {
  const s = spaceOf();
  const name = groupName(g);
  const hint = fill(fold === 'open' ? S.column.fold : fold === 'closed' ? S.column.open : S.column.squeezed, { name });
  setAttr(v.node, 'data-fold', fold);
  setAttr(v.fold, 'aria-expanded', String(fold === 'open'));
  setAttr(v.fold, 'aria-label', hint);
  setTitle(v.fold, hint);
  const shut = fold !== 'open';
  if (v.body.inert !== shut) v.body.inert = shut;
  const tabs = shownTabs(s, g);
  const only = tabs.length === 1 ? panes.get(tabs[0] as string)?.tab : undefined;
  if (only && only.closest('.dp-tabs') === v.tabs) setAttr(only, 'aria-expanded', String(!shut));
  for (const t of tabs) { const p = panes.get(t); if (p) setTitle(p.tab, `${tabs.length > 1 ? specOf(t)?.title ?? '' : hint}${isLocked() ? '' : ` · ${DP.hint}`}`); }
  const on = specOf(activeTab(s, g));
  if (!shut && on) mountPane(on, makePane(on));
}

function itemsOf(list: PanelGroup[]): FitItem[] {
  return list.map((g) => {
    const own = shownTabs(spaceOf(), g).map((t) => specOf(t)).filter((x): x is PanelSpec => !!x);
    const top = (get: (x: PanelSpec) => number): number => Math.max(...own.map(get));
    return {
      id: g.id, open: !g.closed, size: g.size,
      grows: own.some((x) => x.grows),
      least: top((x) => px(x.least, 96)),
      first: top((x) => px(x.first, 240)),
      most: top((x) => px(x.most, Infinity)),
      step: own.length === 1 ? px(own[0]?.step, 0) : 0,
    };
  });
}

export const headHeight = (): number => px('--dp-head-h', 32);

function heldGroup(list: PanelGroup[]): string | null {
  const typed = list.find((g) => { const v = groupView(g.id); return !!v && !!typingIn(v.body); });
  const last = columnsAreDrawers() ? [...opened].reverse().find((id) => list.some((g) => g.id === id && !g.closed)) : undefined;
  return typed?.id ?? (left && list.some((g) => g.id === left) ? left : last ?? null);
}

export function fitColumn(side: PanelSide): void {
  const box = boxOf(side);
  if (!box) return;
  const s = spaceOf();
  const list = shownGroups(s, s[side]);
  if (side === 'bottom') {
    for (const g of list) { const v = groupView(g.id); if (v) { setStyle(v.node, '--dp-body', ''); setClass(v.node, 'fills', true); paintFold(v, g, 'open'); setHidden(v.split, true); } }
    return;
  }
  const items = itemsOf(list);
  const flown = inIcons(side);
  const head = headHeight();
  const tall = box.stack.clientHeight;
  const fitted = fit(items, tall, head, heldGroup(list), opened);
  list.forEach((g, i) => {
    const v = groupView(g.id);
    const f = fitted.get(g.id) as Fitted;
    if (!v) return;
    const key = keyOf(box.ws, g.id);
    if (f.squeezed && !flown) squeezed.add(key); else squeezed.delete(key);
    const fold = foldOf(g);
    const flying = flown && fly?.group === g.id;
    setClass(v.node, 'fills', f.fills);
    setClass(v.node, 'is-gone', f.gone && !flown);
    setClass(v.node, 'is-flown', flying);
    const item = items[i] as FitItem;
    const flat = flown ? (item.grows ? tall - head : Math.min(tall - head, Math.max(item.least, item.size ?? item.first))) : f.body;
    setStyle(v.node, '--dp-body', `${Math.max(0, flat)}px`);
    paintFold(v, g, flown ? (flying ? 'open' : 'closed') : fold);
    const edge = i > 0 && !flown && !isLocked() ? edgeAt(items, fitted, i) : null;
    setHidden(v.split, !edge);
    if (edge) { edges.set(key, edge); setAttr(v.split, 'aria-valuenow', String(fitted.get(edge.grow)?.body ?? 0)); } else edges.delete(key);
  });
  placeFly();
}

function placeFly(): void {
  if (!fly) return;
  const v = groupView(fly.group);
  const box = boxOf(fly.side);
  if (!v || !box) return;
  const from = box.icons.querySelector<HTMLElement>(`[data-group="${fly.group}"]`);
  const top = Math.max(0, Math.min(from ? from.offsetTop : 0, box.node.clientHeight - v.node.offsetHeight));
  setStyle(v.node, '--dp-top', `${Math.round(top)}px`);
}

export const edgeOf = (group: string): Edge | undefined => edges.get(keyOf(workspace(), group));

export function resizeGroup(edge: Edge, side: PanelSide, body: number, done: boolean): void {
  const s = spaceOf();
  const items = itemsOf(shownGroups(s, s[side]));
  const item = items.find((i) => i.id === edge.grow);
  if (!item) return;
  const others = items.reduce((sum, i) => {
    if (i.id === edge.grow || !i.open || squeezed.has(keyOf(workspace(), i.id))) return sum;
    return sum + (i.id === edge.keep ? i.least : bodyOf(i.id));
  }, items.length * headHeight());
  const room = Math.max(item.least, (boxOf(side)?.stack.clientHeight ?? 0) - others);
  const to = Math.round(Math.max(item.least, Math.min(item.most, room, body)));
  const fixed = elasticOf(items).filter((id) => id !== edge.keep && id !== edge.grow).map((id) => [id, bodyOf(id)] as const).filter(([, tall]) => tall > 0);
  if (done) {
    change((next) => {
      for (const g of next[side].groups) {
        const other = fixed.find(([id]) => id === g.id);
        if (g.id === edge.grow) g.size = to;
        else if (other) g.size = other[1];
        else if (g.id === edge.keep) g.size = null;
      }
    });
    return;
  }
  const v = groupView(edge.grow);
  const keep = groupView(edge.keep);
  if (!v || !keep) return;
  setClass(v.node, 'fills', false);
  setClass(keep.node, 'fills', true);
  for (const [id, tall] of fixed) { const other = groupView(id); if (other) { setClass(other.node, 'fills', false); setStyle(other.node, '--dp-body', `${tall}px`); } }
  setStyle(v.node, '--dp-body', `${to}px`);
}

export const bodyOf = (group: string): number => groupView(group)?.body.offsetHeight ?? 0;
export const stepOf = (group: string): number => {
  const g = shownGroupList().find((x) => x.id === group);
  return (g && itemsOf([g])[0]?.step) || 16;
};
const shownGroupList = (): PanelGroup[] => SIDES.flatMap((side) => shownGroups(spaceOf(), spaceOf()[side]));

function paintStrip(box: Box, list: PanelGroup[]): void {
  const s = spaceOf();
  const items = list.flatMap((g) => shownTabs(s, g).map((id, i) => ({ id, group: g.id, first: i === 0 })));
  patchList(box.icons, items, {
    key: (i) => i.id,
    create: (i) => {
      const spec = specOf(i.id);
      const b = el(`<button class="dp-icon" type="button" data-panel="${i.id}"></button>`);
      if (spec?.named) b.dataset.noI18n = '';
      return b;
    },
    update: (b, i) => {
      const spec = specOf(i.id);
      const glyph = spec?.icon ?? 'info';
      setHtml(b, icon(glyph), glyph);
      setTitle(b, spec?.title ?? i.id);
      setAttr(b, 'aria-label', spec?.title ?? i.id);
      b.dataset.group = i.group;
      setClass(b, 'is-first', i.first);
      const g = list.find((x) => x.id === i.group);
      const on = fly?.group === i.group && !!g && activeTab(s, g) === i.id;
      setClass(b, 'is-on', on);
      setAttr(b, 'aria-expanded', String(on));
    },
  });
}

export function setFly(next: typeof fly, focus = false): void {
  const before = fly;
  if (before?.group === next?.group && before?.side === next?.side) { if (next) apply(); return; }
  const inside = before && groupView(before.group)?.node.contains(document.activeElement);
  fly = next;
  apply();
  if (focus && next) groupView(next.group)?.fold.focus({ preventScroll: true });
  else if (inside && before && !next) boxOf(before.side)?.icons.querySelector<HTMLElement>(`[data-group="${before.group}"]`)?.focus({ preventScroll: true });
}
export const flyNow = (): typeof fly => fly;

export function markOpened(group: string): void {
  const at = opened.indexOf(group);
  if (at >= 0) opened.splice(at, 1);
  opened.push(group);
}

export function apply(): void {
  queued = false;
  if (!shell) return;
  const ws = workspace();
  const s = spaceOf(ws);
  if (fly && (!inIcons(fly.side) || !shownGroups(s, s[fly.side]).some((g) => g.id === fly?.group))) fly = null;
  const alive = new Set<string>();
  for (const side of SIDES) {
    const box = boxOf(side, ws);
    if (!box) continue;
    const list = shownGroups(s, s[side]);
    const views = s[side].groups.map((g) => makeGroup(ws, g.id));
    orderNodes(box.stack, views.map((v) => v.node));
    for (const g of s[side].groups) {
      alive.add(keyOf(ws, g.id));
      const v = groupView(g.id) as GroupView;
      for (const p of ['left', 'top', 'width', 'height', '--dp-rank']) setStyle(v.node, p, '');
      paintGroup(v, g, side, g === list[0]);
    }
    setAttr(box.node, 'data-empty', list.length ? 'no' : 'yes');
    setAttr(box.node, 'data-mode', inIcons(side) ? 'icons' : 'full');
    setAttr(shell.root, `data-dp-${side}`, !list.length ? 'none' : inIcons(side) ? 'icons' : 'full');
    if (side !== 'bottom') paintStrip(box, list);
    if (side !== 'bottom' && list[0]) nameSide(ws, side, groupName(list[0]), specOf(activeTab(s, list[0]))?.icon ?? 'columns');
  }
  const layer = layerOf(ws);
  if (layer) {
    orderNodes(layer, [...s.floats].sort((a, b) => a.id.localeCompare(b.id)).map((g) => makeGroup(ws, g.id).node));
    s.floats.forEach((g, rank) => {
      alive.add(keyOf(ws, g.id));
      const v = groupView(g.id) as GroupView;
      squeezed.delete(keyOf(ws, g.id));
      setClass(v.node, 'fills', false);
      setClass(v.node, 'is-gone', false);
      setClass(v.node, 'is-flown', false);
      setHidden(v.split, true);
      paintGroup(v, g, 'float', false);
      paintFold(v, g, g.closed ? 'closed' : 'open');
      setStyle(v.node, '--dp-rank', String(rank));
    });
    placeFloats();
  }
  for (const [key, v] of groups) if (key.startsWith(`${ws}/`) && !alive.has(key)) { v.node.remove(); groups.delete(key); squeezed.delete(key); edges.delete(key); }
  refreshAreas();
  for (const side of SIDES) fitColumn(side);
  setAttr(shell.root, 'data-dp-locked', String(isLocked()));
  tellShown();
  for (const fn of watchers) fn();
}

function tellShown(): void {
  const now = new Set(allSpecs().filter((x) => panelOn(x.id)).map((x) => x.id));
  const before = shownBefore;
  shownBefore = now;
  for (const id of now) if (!before.has(id)) for (const fn of showers) fn(id);
}

export function placeFloats(): void {
  const layer = layerOf();
  if (!layer) return;
  const wide = layer.clientWidth;
  const tall = layer.clientHeight;
  for (const g of spaceOf().floats) {
    const v = groupView(g.id);
    const b = g.box;
    if (!v || !b || !wide || !tall) continue;
    const w = Math.min(b.w, wide);
    const h = g.closed ? headHeight() : Math.min(b.h, tall);
    setStyle(v.node, 'width', `${w}px`);
    setStyle(v.node, 'height', `${h}px`);
    setStyle(v.node, 'left', `${Math.max(0, Math.min(b.x, wide - w))}px`);
    setStyle(v.node, 'top', `${Math.max(0, Math.min(b.y, tall - h))}px`);
  }
}

export function later(): void {
  if (queued) return;
  queued = true;
  queueMicrotask(() => { if (queued) apply(); });
}

export const bottomFree = (): boolean => {
  const box = boxOf('bottom');
  return !!box && allSpecs().some((x) => livesIn(x, workspace()) && x.home.side === 'bottom') && Array.from(box.host.children).every((n) => n === box.node);
};

export const hiddenHere = (id: string): boolean => isHidden(id);

onState(apply);

onShellMounted(({ hosts }) => {
  shell = hosts;
  for (const ws of WORKSPACES) {
    const own: Partial<Record<PanelSide, HTMLElement>> = ws === 'build' ? { left: hosts.left, right: hosts.right } : workspaceHosts(ws);
    for (const side of SIDES) {
      const host = own[side];
      if (!host) continue;
      const node = el(`<div class="dp-box" data-side="${side}" data-mode="full" data-empty="yes"><div class="dp-strip"><button class="ui-icon-btn dp-open" type="button" data-act="full" title="${DP.full}" aria-label="${DP.full}">${icon('columnExpand')}</button><div class="dp-icons" role="toolbar" aria-orientation="vertical" aria-label="${side === 'left' ? W.part.left : W.part.right}"></div></div><div class="dp-stack"></div></div>`);
      host.append(node);
      boxes.set(keyOf(ws, side), { ws, side, host, node, stack: q(node, '.dp-stack'), strip: q(node, '.dp-strip'), icons: q(node, '.dp-icons') });
    }
    const layer = el(`<div class="dp-floats" data-ws="${ws}"></div>`);
    hosts.root.append(layer);
    layers.set(ws, layer);
  }
  onWorkspace(() => { fly = null; apply(); });
  onDrawer(() => { for (const fn of watchers) fn(); });
  hosts.root.addEventListener('click', (e) => {
    const side = (e.target as HTMLElement).closest<HTMLElement>('.ui-ws-side-btn')?.dataset.side as PanelSide | undefined;
    const first = side && openDrawer() === side ? shownGroups(spaceOf(), spaceOf()[side])[0] : undefined;
    if (!side || !first) return;
    markOpened(first.id);
    fitColumn(side);
  });
  window.matchMedia('(max-width: 1023px)').addEventListener('change', () => apply());
  document.addEventListener(LOOK_EVENT, () => apply());
  const release = whenHandsOff(() => { left = null; for (const side of SIDES) fitColumn(side); });
  hosts.root.addEventListener('focusin', (e) => { if (isField(e.target) && e.target.closest('.dp-body')) release(); });
  hosts.root.addEventListener('focusout', (e) => {
    if (!isField(e.target)) return;
    const id = e.target.closest<HTMLElement>('.dp-group')?.dataset.group;
    if (!id) return;
    left = id;
    release();
  });
  const sizer = new ResizeObserver((all) => {
    for (const { target } of all) {
      const box = [...boxes.values()].find((b) => b.stack === target);
      if (box && box.ws === workspace()) { fitColumn(box.side); revealField(box.stack); }
      if (target === layerOf()) placeFloats();
    }
    if (left) release();
  });
  for (const b of boxes.values()) sizer.observe(b.stack);
  for (const l of layers.values()) sizer.observe(l);
});

