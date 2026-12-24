import { settings } from '../../io/settings';
import { CUBE_ROOM } from '../../view/panes';
import { boxAt, nearestFree, setCubeSpot, spotOf, type Box } from '../../view/spot';
import { onCoarse } from '../../view/touch-hub';
import { setAttr } from '../dom';
import { whenViewport } from '../model-view';
import { copyOf, mine, onMine, setMine, VIEW_ITEMS, type Spots, type ViewItem, type WindowKind } from '../my-panels/store';
import { onPlayOpen } from '../play-bar';
import { onShellMounted, type ShellHosts } from '../shell';
import { onWorkspace, workspace } from '../workspaces';

const FIND: Record<ViewItem, string> = {
  bar: '.ui-selbar-room',
  cube: '.fb-cube',
  left: '.ui-ws-side-btn[data-side="left"]',
  right: '.ui-ws-side-btn[data-side="right"]',
  stick: '.fb-stick',
  move: '.fb-touchkeys[data-group="move"]',
  turn: '.fb-touchkeys[data-group="turn"]',
  views: '.ui-view-tools',
  angle: '.ui-hud-angle',
};
const FIXED = ['.ui-play-bar', '.ui-hud-path'];
const INLINE = ['left', 'top', 'right', 'bottom', 'transform'];
const SMALL = 560;
const MIDDLE = 760;

let shell: ShellHosts | null = null;
let moved: ViewItem[] = [];
let asked = 0;
const watchers = new Set<() => void>();

const find = (item: ViewItem): HTMLElement | null => shell?.root.querySelector<HTMLElement>(FIND[item]) ?? null;
export const room = (): { w: number; h: number } => ({ w: shell?.hud.clientWidth ?? 0, h: shell?.hud.clientHeight ?? 0 });
export const roomRect = (): DOMRect => (shell as ShellHosts).hud.getBoundingClientRect();
export function onSettled(fn: () => void): void { watchers.add(fn); }

export function windowKind(): WindowKind {
  const form = document.documentElement.dataset.form;
  if (form !== 'phone' && form !== 'tablet') return 'desktop';
  return `${form}_${window.innerWidth >= window.innerHeight ? 'wide' : 'tall'}`;
}

function within(node: Element | null, grow = 1): Box | null {
  const r = node?.getBoundingClientRect();
  if (!r || !shell || r.width < 1 || r.height < 1) return null;
  const o = roomRect();
  const [w, h] = [r.width * grow, r.height * grow];
  return { x: r.left - o.left - (w - r.width) / 2, y: r.top - o.top - (h - r.height) / 2, w, h };
}

export function boxOf(item: ViewItem): Box | null {
  if (item === 'bar') return within(find('bar')?.querySelector('.ui-selbar') ?? null);
  return within(find(item), item === 'cube' ? CUBE_ROOM : 1);
}

export const present = (): ViewItem[] => (workspace() === 'manual' ? [] : VIEW_ITEMS.filter((i) => boxOf(i) !== null));

export function putAt(item: ViewItem, b: Box): void {
  if (item === 'cube') { setCubeSpot(spotOf(b, room())); return; }
  const node = find(item);
  if (!node || !shell) return;
  const all = room();
  const s = node.style;
  if (item === 'bar') {
    const pad = parseFloat(getComputedStyle(shell.root).getPropertyValue('--hud-pad')) || 0;
    const { at } = spotOf(b, all);
    const low = at[0] === 'b';
    const by = at[1] === 'l' ? b.x - pad : at[1] === 'r' ? b.x + b.w - (all.w - pad) : b.x - (all.w - b.w) / 2;
    setAttr(node, 'data-align', at[1] ?? 'c');
    setAttr(node, 'data-low', low ? 'yes' : 'no');
    s.top = low ? 'auto' : `${Math.round(b.y)}px`;
    s.bottom = low ? `${Math.round(all.h - b.y - b.h)}px` : 'auto';
    s.left = s.right = `${pad}px`;
    s.transform = Math.abs(by) < 0.5 ? 'none' : `translateX(${Math.round(by)}px)`;
    return;
  }
  const from = node.offsetParent?.getBoundingClientRect();
  if (!from) return;
  const o = roomRect();
  s.left = `${Math.round(o.left - from.left + b.x)}px`;
  s.top = `${Math.round(o.top - from.top + b.y)}px`;
  s.right = s.bottom = 'auto';
  s.transform = 'none';
}

function putBack(item: ViewItem): void {
  if (item === 'cube') { setCubeSpot(null); return; }
  const node = find(item);
  if (!node) return;
  for (const name of INLINE) node.style.removeProperty(name);
  if (item === 'bar') { node.removeAttribute('data-align'); node.removeAttribute('data-low'); }
}

export function settle(): void {
  if (!shell) return;
  window.cancelAnimationFrame(asked);
  asked = 0;
  const all = room();
  if (!all.w) return;
  setAttr(shell.root, 'data-room', all.w <= SMALL ? 'small' : all.w <= MIDDLE ? 'middle' : 'wide');
  const own = mine('view_buttons').places[windowKind()] ?? {};
  const asks = workspace() === 'manual' ? [] : VIEW_ITEMS.filter((i) => own[i]);
  setAttr(shell.root, 'data-put', asks.join(' '));
  for (const i of moved) if (!asks.includes(i)) putBack(i);
  moved = asks;
  const taken = [
    ...FIXED.map((q) => within(shell?.hud.querySelector(q) ?? null)),
    ...VIEW_ITEMS.filter((i) => !asks.includes(i)).map(boxOf),
  ].filter((b) => b !== null);
  for (const i of asks) {
    const now = boxOf(i);
    const spot = own[i];
    if (!now || !spot) continue;
    const at = nearestFree(boxAt(spot, now.w, now.h, all), taken, all);
    taken.push(at);
    putAt(i, at);
  }
  for (const fn of watchers) fn();
}

export function settleSoon(): void {
  if (!asked) asked = window.requestAnimationFrame(settle);
}

export function keepSpots(change: Partial<Record<ViewItem, Box>>): void {
  const held = copyOf(mine('view_buttons'));
  const all = room();
  const spots: Spots = { ...held.places[windowKind()] };
  for (const i of present()) {
    const b = change[i] ?? boxOf(i);
    if (b) spots[i] = spotOf(b, all);
  }
  setMine({ view_buttons: { ...held, places: { ...held.places, [windowKind()]: spots } } });
}

export function dropSpots(): void {
  const held = copyOf(mine('view_buttons'));
  delete held.places[windowKind()];
  setMine({ view_buttons: held });
}

export function mirrorHands(): void {
  const held = copyOf(mine('view_buttons'));
  const other = { l: 'r', c: 'c', r: 'l' } as const;
  for (const spots of Object.values(held.places)) {
    for (const i of ['stick', 'move', 'turn'] as const) {
      const s = spots[i];
      if (s) spots[i] = { ...s, at: `${s.at[0] as 't' | 'm' | 'b'}${other[s.at[1] as 'l' | 'c' | 'r']}`, x: s.at[1] === 'c' ? -s.x : s.x };
    }
  }
  setMine({ view_buttons: held });
}

export const ownSpots = (): boolean => mine('view_buttons').places[windowKind()] !== undefined;

export function showOpacity(percent = mine('view_buttons').opacity): void {
  const now = String(percent / 100);
  const s = shell?.root.style;
  if (!s || s.getPropertyValue('--over-opacity') === now) return;
  if (percent === 100) s.removeProperty('--over-opacity');
  else s.setProperty('--over-opacity', now);
}

onShellMounted(({ hosts }) => {
  shell = hosts;
  showOpacity();
  settle();
  new ResizeObserver(settle).observe(hosts.hud);
  new MutationObserver(settleSoon).observe(hosts.root, { attributes: true, attributeFilter: ['data-ws-filled', 'data-off'] });
  new MutationObserver(settleSoon).observe(hosts.viewport, { attributes: true, attributeFilter: ['data-touch-keys', 'data-touch-size', 'data-stick'] });
  onMine((changed) => {
    if (!changed.has('view_buttons')) return;
    showOpacity();
    settle();
  });
  onWorkspace(settleSoon);
  settings.onChange(settleSoon);
  onCoarse(settleSoon);
  onPlayOpen(settleSoon);
  whenViewport((v) => v.onLayout(settleSoon));
});
