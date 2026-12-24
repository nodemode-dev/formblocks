import '../styles/workspaces.css';
import '../styles/drawers.css';
import { q, setAttr, setHtml, setText } from './dom';
import { icon } from './icons';
import { viewport } from './model-view';
import { onShellMounted, type ShellHosts } from './shell';
import { bindWorkspaces, WORKSPACES, type WorkspaceId } from './workspace-commands';

export { WORKSPACES, WORKSPACE_ICONS, type WorkspaceId } from './workspace-commands';
export type PanelWorkspace = Exclude<WorkspaceId, 'build'>;
export type WorkspaceSide = 'left' | 'right';
export interface WorkspaceHosts { left: HTMLElement; right: HTMLElement; bottom: HTMLElement; centre: HTMLElement }

const PANELS: PanelWorkspace[] = ['scene', 'animate', 'manual'];
const AREAS = ['left', 'right', 'bottom', 'centre'] as const;
const SIDES = ['left', 'right'] as const;
const KEY = 'formblocks.workspace';
const NARROW = window.matchMedia('(max-width: 1023px)');

let shell: ShellHosts | null = null;
let now: WorkspaceId = 'build';
let drawer: WorkspaceSide | '' = '';
const hosts = new Map<PanelWorkspace, WorkspaceHosts>();
const watchers = new Set<(id: WorkspaceId, before: WorkspaceId) => void>();
const firsts = new Map<PanelWorkspace, Array<(hosts: WorkspaceHosts) => void>>();
const mounted = new Set<PanelWorkspace>();
let placeholder: ((id: PanelWorkspace) => (hosts: WorkspaceHosts) => void) | null = null;
const drawerWatchers = new Set<() => void>();

function kept(): WorkspaceId {
  try {
    const v = sessionStorage.getItem(KEY);
    return WORKSPACES.find((w) => w === v) ?? 'build';
  } catch {
    return 'build';
  }
}

function keep(id: WorkspaceId): void {
  try { sessionStorage.setItem(KEY, id); } catch { return; }
}

export const workspace = (): WorkspaceId => now;

export function workspaceHosts(id: PanelWorkspace): WorkspaceHosts {
  const got = hosts.get(id);
  if (!got) throw new Error('the shell is not mounted yet: use onShellMounted');
  return got;
}

export function onWorkspace(fn: (id: WorkspaceId, before: WorkspaceId) => void): () => void {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}

function attempt(fn: () => void): void {
  try { fn(); } catch (err) { console.error(err); }
}

function mountFirsts(id: WorkspaceId): void {
  if (id === 'build' || !hosts.has(id)) return;
  const list = firsts.get(id) ?? (mounted.has(id) || !placeholder ? [] : [placeholder(id)]);
  firsts.delete(id);
  mounted.add(id);
  for (const fn of list) attempt(() => fn(workspaceHosts(id)));
}

export function onFirstShow(id: PanelWorkspace, fn: (hosts: WorkspaceHosts) => void): void {
  if (hosts.has(id) && now === id) {
    mounted.add(id);
    attempt(() => fn(workspaceHosts(id)));
    return;
  }
  firsts.set(id, [...firsts.get(id) ?? [], fn]);
}

export function setPlaceholder(fn: typeof placeholder): void { placeholder = fn; }

export function sideHost(id: WorkspaceId, side: WorkspaceSide): HTMLElement | undefined {
  return id === 'build' ? shell?.[side] : hosts.get(id)?.[side];
}

const areaHost = (id: WorkspaceId, area: typeof AREAS[number]): HTMLElement | undefined => (area === 'left' || area === 'right' ? sideHost(id, area) : id === 'build' ? undefined : hosts.get(id)?.[area]);

const filled = (id: WorkspaceId, area: typeof AREAS[number]): boolean => !!areaHost(id, area)?.querySelector(':scope > :not(.ui-side-grip, .dp-box[data-empty="yes"])');

function setInert(node: HTMLElement, on: boolean): void {
  if (node.inert !== on) node.inert = on;
}

const sideButton = (side: WorkspaceSide): HTMLElement => q((shell as ShellHosts).root, `.ui-ws-side-btn[data-side="${side}"]`);

function settle(): void {
  if (!shell) return;
  const { root } = shell;
  setAttr(root, 'data-workspace', now);
  setAttr(root, 'data-ws-filled', AREAS.filter((a) => filled(now, a)).join(' '));
  setAttr(root, 'data-drawer', drawer);
  const building = now === 'build';
  setInert(shell.left, !building);
  setInert(shell.right, !building);
  setInert(shell.strip, filled(now, 'bottom'));
  setInert(shell.viewport, now === 'manual');
  setInert(shell.hud, now === 'manual');
  for (const id of PANELS) for (const area of AREAS) setInert(workspaceHosts(id)[area], id !== now);
  for (const side of SIDES) {
    setAttr(sideButton(side), 'aria-expanded', String(drawer === side));
    for (const id of WORKSPACES) {
      const host = sideHost(id, side);
      if (host) setAttr(host, 'data-open', String(id === now && drawer === side));
    }
  }
}

export const refreshAreas = settle;

function paintSides(): void {
  if (!shell) return;
  for (const side of SIDES) {
    const host = sideHost(now, side);
    if (!host) continue;
    const b = sideButton(side);
    const glyph = host.dataset.icon ?? 'columns';
    setHtml(q(b, '.ui-ws-side-icon'), icon(glyph), glyph);
    setText(q(b, '.ui-ws-side-name'), host.getAttribute('aria-label') ?? '');
  }
}

export function nameSide(id: WorkspaceId, side: WorkspaceSide, label: string, glyph: string): void {
  const host = sideHost(id, side);
  if (!host) return;
  setAttr(host, 'aria-label', label);
  host.dataset.icon = glyph;
  if (id === now) paintSides();
}

export const sidesAreDrawers = (): boolean => NARROW.matches;

export const openDrawer = (): WorkspaceSide | '' => drawer;

export function onDrawer(fn: () => void): void { drawerWatchers.add(fn); }

export function showSide(side: WorkspaceSide | ''): void {
  const next = side && !(sidesAreDrawers() && filled(now, side)) ? '' : side;
  if (next === drawer) return;
  const before = drawer;
  const held = before !== '' && !!sideHost(now, before)?.contains(document.activeElement);
  drawer = next;
  settle();
  if (held && !next && before) sideButton(before).focus({ preventScroll: true });
  for (const fn of drawerWatchers) fn();
}

export function toggleSides(): void {
  showSide(drawer ? '' : filled(now, 'left') ? 'left' : 'right');
}

function visible(node: HTMLElement): boolean {
  return node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
}

function placeFocus(at: Element | null): void {
  if (!shell || !at?.closest('[inert]')) return;
  const places = now === 'build' ? [] : [workspaceHosts(now).left, workspaceHosts(now).right];
  const tabs = Array.from(shell.root.querySelectorAll<HTMLElement>(`.ui-wsw [data-ws="${now}"]`));
  const to = places.find((p, i) => filled(now, i ? 'right' : 'left') && visible(p)) ?? tabs.find(visible);
  to?.focus({ preventScroll: true });
}

export function setWorkspace(id: WorkspaceId): void {
  if (id === now) return;
  const before = now;
  const at = document.activeElement;
  now = id;
  drawer = '';
  if (!shell) return;
  keep(id);
  mountFirsts(id);
  settle();
  paintSides();
  for (const fn of watchers) attempt(() => fn(id, before));
  settle();
  viewport()?.resize();
  placeFocus(at);
}

const openers = new Set<() => void>();
export function onOpenWorkspace(fn: () => void): void { openers.add(fn); }

export function openWorkspace(id: WorkspaceId): void {
  for (const fn of openers) fn();
  setWorkspace(id);
}

bindWorkspaces(openWorkspace, workspace);

onShellMounted(({ hosts: found }) => {
  shell = found;
  for (const id of PANELS) {
    const own = Object.fromEntries(AREAS.map((a) => [a, q(found.root, `.ui-ws-${a}[data-ws="${id}"]`)])) as unknown as WorkspaceHosts;
    hosts.set(id, own);
    const grown = new MutationObserver(() => { if (id === now) settle(); });
    for (const a of AREAS) grown.observe(own[a], { childList: true });
  }
  now = kept();
  settle();
  paintSides();
  q(found.root, '.ui-ws-sides').addEventListener('click', (e) => {
    const side = (e.target as HTMLElement).closest<HTMLElement>('[data-side]')?.dataset.side as WorkspaceSide | undefined;
    if (!side) return;
    showSide(drawer === side ? '' : side);
    if (e.detail === 0) sideHost(now, side)?.querySelector<HTMLElement>('.dp-tab:not([hidden])')?.focus({ preventScroll: true });
  });
  NARROW.addEventListener('change', () => showSide(''));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !drawer || e.defaultPrevented || !sidesAreDrawers()) return;
    e.preventDefault();
    showSide('');
  });
  queueMicrotask(() => {
    mountFirsts(now);
    settle();
    paintSides();
  });
});
