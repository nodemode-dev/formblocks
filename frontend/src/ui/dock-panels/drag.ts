import { el, q, setHidden, setText } from '../dom';
import { onShellMounted } from '../shell';
import { groupAt, letGo, move, type Mover } from './actions';
import { FLOAT_MIN, placeOf, SIDES, type FloatBox, type PanelSide, type PanelTarget } from './layout';
import { change, isLocked, shownGroups, shownTabs, spaceOf, specOf } from './state';
import { bodyOf, bottomFree, boxOf, columnsAreDrawers, edgeOf, groupName, groupView, headHeight, layerOf, mainNode, paneView, placeFloats, resizeGroup, rootNode, setFly, stepOf } from './view';

interface Rect { x: number; y: number; w: number; h: number }
interface Spot { to: PanelTarget; line?: Rect; outline?: Rect }
interface Drag extends Mover { id: number; name: string; x: number; y: number; live: boolean; head: HTMLElement; timer: number; float?: { box: FloatBox; dx: number; dy: number }; spot: Spot | null }

const SLOP = 5;
const HOLD_MS = 280;
const EDGE = 56;
const LINE = 3;

let overlay: HTMLElement;
let ghost: HTMLElement;
let line: HTMLElement;
let outline: HTMLElement;
let drag: Drag | null = null;

const rectOf = (n: Element): Rect => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
const rtl = (): boolean => getComputedStyle(document.documentElement).direction === 'rtl';
const zoom = (): number => { const r = rootNode(); return r && r.offsetWidth ? r.getBoundingClientRect().width / r.offsetWidth : 1; };

function lay(node: HTMLElement, r: Rect | undefined): void {
  setHidden(node, !r);
  if (!r) return;
  const z = zoom();
  node.style.transform = `translate(${Math.round(r.x / z)}px, ${Math.round(r.y / z)}px)`;
  node.style.width = `${Math.round(r.w / z)}px`;
  node.style.height = `${Math.round(r.h / z)}px`;
}

function tabSpot(d: Drag, x: number, y: number): Spot | null {
  const s = spaceOf();
  for (const g of [...[...s.floats].reverse(), ...SIDES.flatMap((side) => shownGroups(s, s[side]))]) {
    const v = groupView(g.id);
    if (!v || v.node.hidden || getComputedStyle(v.node).visibility === 'hidden') continue;
    const head = rectOf(v.fold.parentElement as HTMLElement);
    if (!inside(head, x, y)) {
      if (g.box && g.id !== d.group && inside(rectOf(v.node), x, y)) return null;
      continue;
    }
    if (g.id === d.group && !d.panel) return null;
    const tabs = shownTabs(s, g);
    if (g.id === d.group && tabs.length < 2) return null;
    const flip = rtl();
    let before: string | null = null;
    let edge = 0;
    for (const t of tabs) {
      const r = rectOf((paneView(t) as { tab: HTMLElement }).tab);
      const past = flip ? x > r.x + r.w / 2 : x < r.x + r.w / 2;
      edge = flip ? r.x : r.x + r.w;
      if (past) { before = t; edge = flip ? r.x + r.w : r.x; break; }
    }
    return { to: { kind: 'tab', group: g.id, before }, outline: head, line: { x: edge - LINE / 2, y: head.y + 4, w: LINE, h: head.h - 8 } };
  }
  return null;
}

function columnSpot(x: number, y: number): Spot | null {
  const s = spaceOf();
  const main = mainNode();
  if (!main) return null;
  const view = rectOf(main);
  const drawers = columnsAreDrawers();
  for (const side of SIDES) {
    const box = boxOf(side);
    if (!box || (side === 'bottom' && !bottomFree())) continue;
    const list = shownGroups(s, s[side]);
    const across = side === 'bottom';
    if (!list.length) {
      if (drawers && !across) continue;
      const far = (side === 'left') === rtl();
      const r = across ? { x: view.x, y: view.y + view.h - EDGE, w: view.w, h: EDGE } : { x: far ? view.x + view.w - EDGE : view.x, y: view.y, w: EDGE, h: view.h };
      if (inside(r, x, y)) return { to: { kind: 'column', side, before: null }, outline: r };
      continue;
    }
    const host = rectOf(box.host);
    if (getComputedStyle(box.host).visibility === 'hidden' || !inside(host, x, y)) continue;
    if (box.node.dataset.mode === 'icons') return { to: { kind: 'column', side, before: null }, outline: host };
    const rects = list.map((g) => rectOf((groupView(g.id) as { node: HTMLElement }).node));
    const flip = across && rtl();
    let at = rects.findIndex((r) => (across ? (flip ? x > r.x + r.w / 2 : x < r.x + r.w / 2) : y < r.y + r.h / 2));
    const last = rects[rects.length - 1] as Rect;
    if (at < 0) at = rects.length;
    const r = rects[at];
    const mark = across
      ? { x: (r ? (flip ? r.x + r.w : r.x) : flip ? last.x : last.x + last.w) - LINE / 2, y: host.y, w: LINE, h: host.h }
      : { x: host.x, y: Math.min(host.y + host.h - LINE, Math.max(host.y, (r ? r.y : last.y + last.h) - LINE / 2)), w: host.w, h: LINE };
    return { to: { kind: 'column', side, before: list[at]?.id ?? null }, line: mark };
  }
  return null;
}

function floatBox(d: Drag, x: number, y: number): FloatBox {
  const z = zoom();
  const layer = rectOf(layerOf() as HTMLElement);
  const v = groupView(d.group);
  const w = Math.max(FLOAT_MIN.w, Math.min(320, v?.node.offsetWidth ?? 300));
  const h = Math.max(200, Math.min(460, bodyOf(d.group) + headHeight()));
  const far = rtl() ? w - 40 : 40;
  return { x: Math.max(0, Math.round((x - layer.x) / z - far)), y: Math.max(0, Math.round((y - layer.y) / z - headHeight() / 2)), w, h };
}

function look(d: Drag, x: number, y: number): void {
  const z = zoom();
  const layer = layerOf() as HTMLElement;
  d.spot = tabSpot(d, x, y) ?? columnSpot(x, y);
  if (d.float) {
    const { box, dx, dy } = d.float;
    box.x = Math.max(0, Math.min(layer.clientWidth - box.w, Math.round((x - dx) / z)));
    const v = groupView(d.group);
    box.y = Math.max(0, Math.min(layer.clientHeight - (v?.node.offsetHeight ?? headHeight()), Math.round((y - dy) / z)));
    if (v) { v.node.style.left = `${box.x}px`; v.node.style.top = `${box.y}px`; }
  } else {
    ghost.style.transform = `translate(${Math.round(x / z + 14)}px, ${Math.round(y / z + 12)}px)`;
    if (!d.spot) {
      const r = rectOf(layer);
      const over = headIn(d, x, y);
      if (!over && inside(r, x, y)) {
        const box = floatBox(d, x, y);
        d.spot = { to: { kind: 'float', box }, outline: { x: r.x + box.x * z, y: r.y + box.y * z, w: box.w * z, h: box.h * z } };
      }
    }
  }
  lay(line, d.spot?.line);
  lay(outline, d.spot?.outline);
}

function headIn(d: Drag, x: number, y: number): boolean {
  const v = groupView(d.group);
  return !!v && inside(rectOf(v.fold.parentElement as HTMLElement), x, y);
}

function begin(d: Drag, x: number, y: number): void {
  d.live = true;
  window.clearTimeout(d.timer);
  const v = groupView(d.group);
  const s = spaceOf();
  const at = placeOf(s, d.group);
  if (at === 'float' && !d.panel) {
    const g = s.floats.find((f) => f.id === d.group);
    const node = v?.node as HTMLElement;
    const layer = rectOf(layerOf() as HTMLElement);
    const now = rectOf(node);
    const z = zoom();
    if (g?.box) d.float = { box: { ...g.box, x: Math.round((now.x - layer.x) / z), y: Math.round((now.y - layer.y) / z), w: Math.round(now.w / z) }, dx: d.x - now.x + layer.x, dy: d.y - now.y + layer.y };
  } else (d.panel ? paneView(d.panel)?.tab : v?.node)?.classList.add('is-lifted');
  document.documentElement.classList.add('is-moving-panel');
  setText(ghost, d.name);
  setHidden(ghost, !!d.float);
  setHidden(overlay, false);
  look(d, x, y);
}

function finish(drop: boolean): void {
  const d = drag;
  drag = null;
  if (!d) return;
  window.clearTimeout(d.timer);
  if (!d.live) return;
  document.documentElement.classList.remove('is-moving-panel');
  for (const n of document.querySelectorAll('.is-lifted')) n.classList.remove('is-lifted');
  setHidden(overlay, true);
  lay(line, undefined);
  lay(outline, undefined);
  const swallow = (e: Event): void => { e.stopPropagation(); e.preventDefault(); };
  window.addEventListener('click', swallow, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener('click', swallow, true), 0);
  if (drop && d.float && !d.spot) {
    const { box } = d.float;
    change((s) => { const g = s.floats.find((f) => f.id === d.group); if (g?.box) g.box = { ...g.box, x: box.x, y: box.y }; });
    return;
  }
  if (!drop || !d.spot) { placeFloats(); return; }
  setFly(null);
  letGo();
  move(d, d.spot.to);
}

function press(e: PointerEvent): void {
  const at = e.target as HTMLElement;
  const head = at.closest<HTMLElement>('.dp-head');
  if (!head || e.button !== 0 || drag || isLocked() || at.closest('.ui-icon-btn')) return;
  const group = groupAt(head);
  const s = spaceOf();
  const g = SIDES.flatMap((side) => s[side].groups).concat(s.floats).find((x) => x.id === group);
  if (!g) return;
  const tab = at.closest<HTMLElement>('.dp-tab')?.dataset.panel;
  const panel = tab && shownTabs(s, g).length > 1 ? tab : undefined;
  const mine: Drag = { id: e.pointerId, group, panel, name: panel ? specOf(panel)?.title ?? '' : groupName(g), x: e.clientX, y: e.clientY, live: false, head, timer: 0, spot: null };
  drag = mine;
  if (e.pointerType === 'touch') mine.timer = window.setTimeout(() => { if (drag === mine) { head.setPointerCapture(mine.id); begin(mine, mine.x, mine.y); } }, HOLD_MS);
}

function pointer(e: PointerEvent): void {
  const d = drag;
  if (!d || e.pointerId !== d.id) return;
  if (d.live) { look(d, e.clientX, e.clientY); return; }
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < (e.pointerType === 'touch' ? SLOP * 2 : SLOP)) return;
  if (e.pointerType === 'touch' || !(e.buttons & 1)) { finish(false); return; }
  d.head.setPointerCapture(d.id);
  begin(d, e.clientX, e.clientY);
}

function edges(root: HTMLElement): void {
  let now: { edge: NonNullable<ReturnType<typeof edgeOf>>; side: PanelSide; y: number; from: number; node: HTMLElement } | null = null;
  const to = (y: number): number => (now ? now.from + ((y - now.y) / zoom()) * now.edge.dir : 0);
  root.addEventListener('pointerdown', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.dp-split');
    const group = groupAt(node);
    const edge = node && edgeOf(group);
    const side = placeOf(spaceOf(), group);
    if (!node || !edge || e.button !== 0 || !side || side === 'float') return;
    e.preventDefault();
    node.setPointerCapture(e.pointerId);
    node.classList.add('is-dragging');
    now = { edge, side, y: e.clientY, from: bodyOf(edge.grow), node };
  });
  root.addEventListener('pointermove', (e) => { if (now?.node.hasPointerCapture(e.pointerId)) resizeGroup(now.edge, now.side, to(e.clientY), false); });
  const end = (e: PointerEvent): void => {
    if (!now?.node.hasPointerCapture(e.pointerId)) return;
    const { node, edge, side, y } = now;
    const body = to(e.type === 'pointercancel' ? y : e.clientY);
    node.classList.remove('is-dragging');
    now = null;
    resizeGroup(edge, side, body, true);
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('dblclick', (e) => {
    const edge = edgeOf(groupAt((e.target as HTMLElement).closest('.dp-split')));
    if (edge) change((s) => { for (const g of SIDES.flatMap((side) => s[side].groups)) if (g.id === edge.grow || g.id === edge.keep) g.size = null; });
  });
  root.addEventListener('keydown', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.dp-split');
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    const group = groupAt(node);
    const edge = node && edgeOf(group);
    const side = placeOf(spaceOf(), group);
    if (!by || !edge || !side || side === 'float') return;
    e.preventDefault();
    e.stopPropagation();
    resizeGroup(edge, side, bodyOf(edge.grow) + by * edge.dir * stepOf(edge.grow), true);
  });
}

function corners(root: HTMLElement): void {
  let now: { group: string; node: HTMLElement; x: number; y: number; w: number; h: number } | null = null;
  const size = (w: number, h: number, done: boolean): void => {
    const layer = layerOf();
    if (!now || !layer) return;
    const { group, node } = now;
    const wide = Math.round(Math.max(FLOAT_MIN.w, Math.min(layer.clientWidth - node.offsetLeft, w)));
    const tall = Math.round(Math.max(FLOAT_MIN.h, Math.min(layer.clientHeight - node.offsetTop, h)));
    node.style.width = `${wide}px`;
    node.style.height = `${tall}px`;
    if (done) change((s) => { const g = s.floats.find((f) => f.id === group); if (g?.box) g.box = { x: node.offsetLeft, y: node.offsetTop, w: wide, h: tall }; });
  };
  const take = (at: Element | null, x = 0, y = 0): boolean => {
    const corner = at?.closest('.dp-corner');
    const node = corner?.closest<HTMLElement>('.dp-group');
    if (!corner || !node || isLocked()) return false;
    now = { group: groupAt(node), node, x, y, w: node.offsetWidth, h: node.offsetHeight };
    return true;
  };
  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !take(e.target as Element, e.clientX, e.clientY)) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', (e) => { if (now && (e.target as HTMLElement).hasPointerCapture(e.pointerId)) size(now.w + (e.clientX - now.x) / zoom(), now.h + (e.clientY - now.y) / zoom(), false); });
  const end = (e: PointerEvent): void => {
    if (!now) return;
    size(now.w + (e.clientX - now.x) / zoom(), now.h + (e.clientY - now.y) / zoom(), true);
    now = null;
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('keydown', (e) => {
    const step = ({ ArrowRight: [16, 0], ArrowLeft: [-16, 0], ArrowDown: [0, 16], ArrowUp: [0, -16] } as Record<string, [number, number]>)[e.key];
    if (!step || !take(e.target as Element)) return;
    e.preventDefault();
    e.stopPropagation();
    if (now) size(now.w + step[0], now.h + step[1], true);
    now = null;
  });
}

onShellMounted(({ hosts: { root } }) => {
  overlay = el('<div class="dp-drag" aria-hidden="true" hidden><div class="dp-outline" hidden></div><div class="dp-line" hidden></div><div class="dp-ghost"></div></div>');
  ghost = q(overlay, '.dp-ghost');
  line = q(overlay, '.dp-line');
  outline = q(overlay, '.dp-outline');
  root.append(overlay);
  root.addEventListener('pointerdown', press);
  window.addEventListener('pointermove', pointer, true);
  window.addEventListener('pointerup', (e) => { if (drag?.id === e.pointerId) finish(true); }, true);
  window.addEventListener('pointercancel', (e) => { if (drag?.id === e.pointerId) finish(false); }, true);
  window.addEventListener('blur', () => finish(false));
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !drag?.live) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    finish(false);
  }, true);
  edges(root);
  corners(root);
});
