import './side-widths.css';
import { settings } from '../io/settings';
import { commands } from './commands';
import { store, stored } from './dom';
import { onShellMounted } from './shell';
import { S } from './strings';

type Side = 'parts' | 'right';
type Widths = Record<Side, number | null>;

const MIN = 200;
const MAX = 800;
const STEP = 16;
const SAVE_MS = 400;
const MIRROR = 'formblocks.sideWidths';
const PROP: Record<Side, string> = { parts: '--parts-w', right: '--right-w' };
const FIRST: Widths = { parts: null, right: null };

const width = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= MIN && v <= MAX ? v : null);
const read = (raw: unknown): Widths => {
  if (!raw || typeof raw !== 'object') return { ...FIRST };
  const r = raw as Record<string, unknown>;
  return { parts: width(r.parts), right: width(r.right) };
};
const same = (a: Widths, b: Widths): boolean => a.parts === b.parts && a.right === b.right;

function fromMirror(): Widths {
  try {
    const kept = stored(MIRROR);
    return kept ? read(JSON.parse(kept)) : { ...FIRST };
  } catch {
    return { ...FIRST };
  }
}

let widths = fromMirror();
let root: HTMLElement | null = null;
let saving = 0;
let synced = false;

function paint(side: Side, px: number | null): void {
  if (!root) return;
  const next = px === null ? '' : `${px}px`;
  if (root.style.getPropertyValue(PROP[side]) !== next) {
    if (next) root.style.setProperty(PROP[side], next);
    else root.style.removeProperty(PROP[side]);
  }
}

function keep(next: Widths, engine = true): void {
  widths = next;
  store(MIRROR, JSON.stringify(next));
  if (!engine || !synced) return;
  window.clearTimeout(saving);
  saving = window.setTimeout(() => { void settings.set({ side_widths: widths }); }, SAVE_MS);
}

function room(side: Side): number {
  if (!root) return MAX;
  const other = side === 'parts' ? 'right' : 'parts';
  const otherW = root.querySelector<HTMLElement>(other === 'parts' ? '.ui-parts' : '.ui-right')?.offsetWidth ?? 0;
  const least = parseFloat(getComputedStyle(root).getPropertyValue('--viewport-min-w')) || 320;
  return Math.max(MIN, Math.min(MAX, root.clientWidth - otherW - least));
}

function set(side: Side, px: number | null, save: boolean): void {
  const value = px === null ? null : Math.round(Math.min(room(side), Math.max(MIN, px)));
  paint(side, value);
  if (save && widths[side] !== value) keep({ ...widths, [side]: value });
}

commands.add({
  id: 'view.panelWidthsReset',
  title: S.side.reset.title,
  summary: S.side.reset.summary,
  icon: 'columns',
  group: S.group.view,
  run: () => {
    set('parts', null, true);
    set('right', null, true);
  },
});

settings.onChange((s) => {
  const theirs = read(s['side_widths']);
  if (!synced) {
    synced = true;
    if (same(theirs, FIRST) && !same(widths, FIRST)) { keep(widths); return; }
  }
  if (same(theirs, widths)) return;
  keep(theirs, false);
  paint('parts', theirs.parts);
  paint('right', theirs.right);
});

onShellMounted(({ hosts }) => {
  root = hosts.root;
  paint('parts', widths.parts);
  paint('right', widths.right);
  const grip = (side: Side, host: HTMLElement, grows: 1 | -1): void => {
    const node = document.createElement('div');
    node.className = `ui-side-grip ui-side-grip-${side}`;
    node.tabIndex = 0;
    node.setAttribute('role', 'separator');
    node.setAttribute('aria-orientation', 'vertical');
    node.setAttribute('aria-label', S.side[side]);
    node.title = S.side.hint;
    host.appendChild(node);
    let start = 0;
    let from = 0;
    node.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      node.setPointerCapture(event.pointerId);
      start = event.clientX;
      from = host.offsetWidth;
      node.classList.add('is-dragging');
    });
    node.addEventListener('pointermove', (event) => {
      if (!node.hasPointerCapture(event.pointerId)) return;
      set(side, from + (event.clientX - start) * grows, false);
    });
    const end = (event: PointerEvent): void => {
      if (!node.hasPointerCapture(event.pointerId)) return;
      node.releasePointerCapture(event.pointerId);
      node.classList.remove('is-dragging');
      set(side, host.offsetWidth, true);
    };
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
    node.addEventListener('dblclick', () => set(side, null, true));
    node.addEventListener('keydown', (event) => {
      const by = event.key === 'ArrowRight' ? STEP : event.key === 'ArrowLeft' ? -STEP : 0;
      if (!by) return;
      event.preventDefault();
      event.stopPropagation();
      set(side, host.offsetWidth + by * grows, true);
    });
  };
  grip('parts', hosts.panel, 1);
  grip('right', hosts.right, -1);
  for (const host of hosts.root.querySelectorAll<HTMLElement>('.ui-ws-left')) grip('parts', host, 1);
  for (const host of hosts.root.querySelectorAll<HTMLElement>('.ui-ws-right')) grip('right', host, -1);
});
