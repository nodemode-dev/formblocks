import { commands } from '../commands';
import { el, setText } from '../dom';
import { rule, openRowMenu, type RowAction } from '../row-menu';
import { onShellMounted } from '../shell';
import { S, fill } from '../strings';
import { W } from '../workspace-strings';
import { showSide } from '../workspaces';
import { allGroups, groupOf, moveGroup, movePanel, placeOf, type FloatBox, type PanelGroup, type PanelSide, type PanelSpace, type PanelTarget } from './layout';
import { activeTab, change, goHome, isLocked, setLocked, shownGroups, shownTabs, spaceOf, specOf } from './state';
import { DP } from './strings';
import { bodyOf, boxOf, columnsAreDrawers, flyNow, foldOf, groupName, groupView, headHeight, inIcons, layerOf, markOpened, paneView, setFly } from './view';

export interface Mover { group: string; panel?: string }

export const groupAt = (node: Element | null): string => node?.closest<HTMLElement>('.dp-group')?.dataset.group ?? '';
export const findGroup = (id: string): PanelGroup | undefined => allGroups(spaceOf()).find((g) => g.id === id);

let say: HTMLElement | null = null;

function tell(panel: string): void {
  const s = spaceOf();
  const g = groupOf(s, panel);
  const at = g && placeOf(s, g.id);
  if (!g || !at) return;
  const tabs = shownTabs(s, g);
  const list = tabs.length > 1 ? tabs : (at === 'float' ? s.floats : shownGroups(s, s[at])).map((x) => (x === g ? panel : x.id));
  setText(say, fill(W.part.moved, { name: specOf(panel)?.title ?? '', n: list.indexOf(panel) + 1, of: list.length }));
}

export function move(what: Mover, to: PanelTarget): void {
  const g = findGroup(what.group);
  if (!g) return;
  const panel = what.panel ?? activeTab(spaceOf(), g);
  const at = document.activeElement;
  const held = at instanceof HTMLElement && at.closest('.dp-head') && groupAt(at) === what.group ? at.className : '';
  change((s) => {
    if (what.panel) movePanel(s, what.panel, to);
    else moveGroup(s, what.group, to);
    const own = groupOf(s, panel);
    if (!own) return;
    if (to.kind === 'float') own.closed = false;
    if (!own.closed) markOpened(own.id);
  });
  tell(panel);
  if (!held || document.activeElement === at) return;
  if (at?.isConnected && at instanceof HTMLElement) at.focus({ preventScroll: true });
  else paneView(panel)?.tab.focus({ preventScroll: true });
}

export function letGo(): void {
  const at = document.activeElement;
  if (at instanceof HTMLElement && at.closest('.dp-tab')) at.blur();
}

export function toggleFold(id: string): void {
  const g = findGroup(id);
  if (!g) return;
  if (flyNow()?.group === id) { setFly(null, true); return; }
  const shut = foldOf(g) === 'open';
  if (!shut) markOpened(id);
  change((s) => { const own = allGroups(s).find((x) => x.id === id); if (own) own.closed = shut; });
}

export function selectTab(panel: string): void {
  const g = groupOf(spaceOf(), panel);
  if (!g) return;
  if (foldOf(g) !== 'open') markOpened(g.id);
  change((s) => {
    const own = groupOf(s, panel) as PanelGroup;
    own.on = panel;
    if (flyNow()?.group !== own.id) own.closed = false;
  });
}

export function setIcons(side: PanelSide, on: boolean): void {
  setFly(null);
  change((s) => { s[side].icons = on; });
  if (on) boxOf(side)?.strip.querySelector<HTMLElement>('.dp-open')?.focus({ preventScroll: true });
}

export function dropFloat(id: string): void {
  const g = findGroup(id);
  if (g) change((s) => { for (const t of [...g.tabs]) goHome(s, t); if (g.on) { const own = groupOf(s, g.on); if (own) { own.on = g.on; own.closed = false; } } });
}

function floatBox(id: string): FloatBox {
  const layer = layerOf();
  const node = groupView(id)?.node;
  const n = spaceOf().floats.length;
  const w = Math.max(240, Math.min(320, node?.offsetWidth ?? 300));
  const h = Math.max(200, Math.min(460, bodyOf(id) + headHeight()));
  const x = Math.round(((layer?.clientWidth ?? 800) - w) / 2) + n * 28;
  return { x: Math.max(0, x), y: 48 + n * 28, w, h };
}

const other = (side: PanelSide): PanelSide => (side === 'left' ? 'right' : 'left');

function step(s: PanelSpace, g: PanelGroup, side: PanelSide, by: 1 | -1): PanelTarget | null {
  const list = shownGroups(s, s[side]);
  const at = list.findIndex((x) => x.id === g.id);
  const next = at + by;
  if (at < 0 || next < 0 || next >= list.length) return null;
  return { kind: 'column', side, before: (by < 0 ? list[next] : list[next + 1])?.id ?? null };
}

function stepTab(s: PanelSpace, g: PanelGroup, panel: string, by: 1 | -1): PanelTarget | null {
  const tabs = shownTabs(s, g);
  const next = tabs.indexOf(panel) + by;
  if (next < 0 || next >= tabs.length) return null;
  return { kind: 'tab', group: g.id, before: (by < 0 ? tabs[next] : tabs[next + 1]) ?? null };
}

const extras: Array<(panel: string) => RowAction[]> = [];
export function onPanelMenu(fn: (panel: string) => RowAction[]): void { extras.push(fn); }

export function openMenu(id: string, from: HTMLElement, at: { x: number; y: number; end?: boolean }, picked?: string): void {
  const s = spaceOf();
  const g = findGroup(id);
  const place = g && placeOf(s, id);
  if (!g || !place) return;
  const free = !isLocked();
  const panel = picked ?? activeTab(s, g);
  const many = shownTabs(s, g).length > 1;
  const mover: Mover = { group: id };
  const own: Mover = { group: id, panel };
  const go = (key: string, label: string, icon: string, what: Mover, to: PanelTarget | null): RowAction =>
    ({ id: key, label, icon, enabled: free && !!to, run: () => { if (to) move(what, to); } });
  const list: RowAction[] = [];
  if (place !== 'float') {
    const across = place === 'bottom';
    list.push(
      go('up', DP.up, 'chevronUp', mover, across ? null : step(s, g, place, -1)),
      go('down', DP.down, 'chevronDown', mover, across ? null : step(s, g, place, 1)),
      go('side', DP.side, 'columns', mover, { kind: 'column', side: other(place), before: null }),
    );
  }
  if (many) {
    const next = s[place === 'float' ? 'right' : place].groups;
    list.push(
      rule('tabs'),
      go('back', DP.tabBack, 'chevronLeft', own, stepTab(s, g, panel, -1)),
      go('on', DP.tabOn, 'chevronRight', own, stepTab(s, g, panel, 1)),
      go('apart', DP.apart, 'layoutHorizontal', own, { kind: 'column', side: place === 'float' ? 'right' : place, before: place === 'float' ? null : next[next.findIndex((x) => x.id === id) + 1]?.id ?? null }),
    );
  }
  const rest = [...shownGroups(s, s.left), ...shownGroups(s, s.right), ...shownGroups(s, s.bottom), ...s.floats.filter((x) => shownTabs(s, x).length)].filter((x) => x.id !== id);
  if (rest.length) list.push(rule('merge'), ...rest.map((x) => go(`tab:${x.id}`, fill(DP.tabOf, { name: groupName(x) }), specOf(activeTab(s, x))?.icon ?? 'columns', own, { kind: 'tab', group: x.id, before: null })));
  list.push(rule('place'));
  if (place === 'float') list.push({ id: 'dock', label: DP.dock, icon: 'panelDock', enabled: free, run: () => dropFloat(id) });
  else list.push(go('float', DP.float, 'panelFloat', own, { kind: 'float', box: floatBox(id) }));
  if (place === 'left' || place === 'right') {
    const icons = s[place].icons;
    if (!columnsAreDrawers()) list.push({ id: 'icons', label: icons ? DP.full : DP.icons, icon: icons ? 'columnExpand' : 'columnCollapse', run: () => setIcons(place, !icons) });
  }
  if (place !== 'bottom' && !(place !== 'float' && inIcons(place))) list.push({ id: 'fold', label: fill(foldOf(g) === 'open' ? S.column.fold : S.column.open, { name: groupName(g) }), icon: 'chevronDown', run: () => toggleFold(id) });
  list.push(
    { id: 'hide', label: DP.hide, icon: 'eyeOff', run: () => { change((n) => { if (!n.hidden.includes(panel)) n.hidden.push(panel); }); document.querySelector<HTMLElement>('.dp-fold')?.focus({ preventScroll: true }); } },
    rule('all'),
    { id: 'lock', label: DP.lock.title, icon: 'layoutLock', hint: DP.lock.summary, on: isLocked(), run: () => setLocked(!isLocked()) },
    { id: 'reset', label: DP.reset.title, icon: 'layoutReset', hint: DP.reset.summary, run: () => { commands.run('view.layout_reset'); } },
    ...extras.flatMap((fn) => fn(panel)),
  );
  openRowMenu(list, at, from, fill(DP.actions, { name: specOf(panel)?.title ?? '' }));
}

function keys(e: KeyboardEvent): void {
  const at = e.target as HTMLElement;
  if (!at.closest('.dp-tab') || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const g = findGroup(groupAt(at));
  if (!g) return;
  const s = spaceOf();
  const tab = at.closest<HTMLElement>('.dp-tab')?.dataset.panel;
  const tabs = shownTabs(s, g);
  const flat = { ArrowLeft: -1, ArrowRight: 1 }[e.key] as 1 | -1 | undefined;
  const tall = { ArrowUp: -1, ArrowDown: 1 }[e.key] as 1 | -1 | undefined;
  const turn = getComputedStyle(at).direction === 'rtl' ? -1 : 1;
  const stop = (): void => { e.preventDefault(); e.stopPropagation(); };
  if (!e.altKey) {
    if (!tab || tabs.length < 2) return;
    const now = tabs.indexOf(tab);
    const next = flat ? tabs[(now + flat * turn + tabs.length) % tabs.length] : e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[tabs.length - 1] : undefined;
    if (!next) return;
    stop();
    selectTab(next);
    paneView(next)?.tab.focus({ preventScroll: true });
    return;
  }
  if (!flat && !tall) return;
  stop();
  if (isLocked()) return;
  const place = placeOf(s, g.id);
  if (!place) return;
  if (tab && tabs.length > 1 && flat) {
    const to = stepTab(s, g, tab, (flat * turn) as 1 | -1);
    if (to) move({ group: g.id, panel: tab }, to);
    return;
  }
  if (place === 'float') {
    change((n) => { const f = n.floats.find((x) => x.id === g.id); if (f?.box) { f.box.x = Math.max(0, f.box.x + (flat ?? 0) * 16); f.box.y = Math.max(0, f.box.y + (tall ?? 0) * 16); } });
    return;
  }
  const to: PanelTarget | null = tall ? step(s, g, place, tall) : place === 'bottom' ? null : { kind: 'column', side: flat === turn ? 'right' : 'left', before: null };
  if (to && !(to.kind === 'column' && !tall && to.side === place)) move({ group: g.id }, to);
}

onShellMounted(({ hosts: { root } }) => {
  say = el('<div class="dp-say" role="status"></div>');
  root.append(say);
  root.addEventListener('click', (e) => {
    const at = e.target as HTMLElement;
    const button = at.closest<HTMLElement>('.dp-box [data-act], .dp-floats [data-act]');
    const act = button?.dataset.act;
    const id = groupAt(at);
    const side = at.closest<HTMLElement>('.dp-box')?.dataset.side as PanelSide;
    if (button && act === 'more') {
      const r = button.getBoundingClientRect();
      openMenu(id, button, { x: r.right, y: r.bottom + 4, end: true });
      return;
    }
    if (act === 'fold') { toggleFold(id); return; }
    if (act === 'icons') { setIcons(side, true); return; }
    if (act === 'full') { setIcons(side, false); groupView(shownGroups(spaceOf(), spaceOf()[side])[0]?.id ?? '')?.fold.focus({ preventScroll: true }); return; }
    if (act === 'dock') { dropFloat(id); return; }
    if (act === 'shut') { showSide(''); return; }
    const tab = at.closest<HTMLElement>('.dp-tab')?.dataset.panel;
    if (tab) {
      const g = findGroup(id);
      if (g && shownTabs(spaceOf(), g).length > 1) selectTab(tab); else toggleFold(id);
      if (e.detail > 0) letGo();
      return;
    }
    const icon = at.closest<HTMLElement>('.dp-icon');
    if (!icon) return;
    const group = icon.dataset.group as string;
    const panel = icon.dataset.panel as string;
    const g = findGroup(group);
    if (!g) return;
    if (flyNow()?.group === group && activeTab(spaceOf(), g) === panel) { setFly(null, true); return; }
    if (g.tabs.length > 1) change((s) => { const own = groupOf(s, panel); if (own) own.on = panel; });
    setFly({ side, group }, e.detail === 0);
  });
  root.addEventListener('contextmenu', (e) => {
    const at = e.target as HTMLElement;
    const icon = at.closest<HTMLElement>('.dp-icon');
    const head = at.closest<HTMLElement>('.dp-head');
    if (!icon && !head) return;
    e.preventDefault();
    e.stopPropagation();
    if ((e as PointerEvent).pointerType === 'touch') return;
    const id = icon?.dataset.group ?? groupAt(head);
    const from = icon ?? at.closest<HTMLElement>('button') ?? groupView(id)?.more ?? at;
    const r = from.getBoundingClientRect();
    openMenu(id, from, e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : { x: r.left, y: r.bottom + 4 }, icon?.dataset.panel ?? at.closest<HTMLElement>('.dp-tab')?.dataset.panel);
  });
  root.addEventListener('keydown', keys);
  root.addEventListener('pointerdown', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('.dp-floats > .dp-group')?.dataset.group;
    const floats = spaceOf().floats;
    if (!id || floats[floats.length - 1]?.id === id) return;
    change((s) => { const i = s.floats.findIndex((f) => f.id === id); s.floats.push(...s.floats.splice(i, 1)); });
  }, true);
  document.addEventListener('pointerdown', (e) => {
    const now = flyNow();
    const at = e.target as Element;
    if (!now || !root.contains(at) || at.closest('.dp-strip') || groupView(now.group)?.node.contains(at)) return;
    setFly(null);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const now = flyNow();
    if (!now || !groupView(now.group)?.node.contains(document.activeElement)) return;
    e.preventDefault();
    setFly(null, true);
  });
});
