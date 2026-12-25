import '../../styles/arrange.css';
import { settings } from '../../io/settings';
import { EDGE, nearestFree, type Box } from '../../view/spot';
import { commands } from '../commands';
import { el, patchList, q, setAttr, setHidden, setText } from '../dom';
import { closeHome } from '../home';
import { icon } from '../icons';
import { onShows, setShows, showable, showsNow } from '../my-panels/shows';
import { mine, OPACITY_LEAST, setMine, type Show, type ViewItem } from '../my-panels/store';
import { MP } from '../my-panels/strings';
import { segmented, sliderField } from '../panel-parts';
import { onShellMounted } from '../shell';
import { S, fill } from '../strings';
import { TK } from '../touch-strings';
import { onWorkspace, openWorkspace, showSide, workspace } from '../workspaces';
import { boxOf, dropSpots, keepSpots, onSettled, ownSpots, present, putAt, room, roomRect, settle, settleSoon, showOpacity } from './place';
import { AR } from './strings';

const HIDES: Partial<Record<ViewItem, Show[]>> = { bar: ['bar'], cube: ['cube'], stick: ['stick'], move: ['touch'], turn: ['touch'], views: ['display', 'layouts'], angle: ['angle'] };
const OFFERED: Show[] = ['bar', 'cube', 'stick', 'touch', 'display', 'layouts', 'angle'];
const SNAP = 8;
const STEP = 10;
const FURTHEST = 80;
const WAYS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

interface Line { at: number; line: number }
interface Drag { id: number; item: ViewItem; node: HTMLElement; box: Box; x: number; y: number; others: Box[]; land: Box; went: boolean }

let toggle: (() => void) | null = null;
let isOn = false;

commands.add({ id: 'view.arrange', title: AR.cmd.title, summary: AR.cmd.summary, icon: 'panelFloat', group: S.group.view, checked: () => isOn, run: () => toggle?.() });

function near(want: number, lines: Line[]): Line | null {
  let best: Line | null = null;
  for (const l of lines) if (Math.abs(l.at - want) <= SNAP && (!best || Math.abs(l.at - want) < Math.abs(best.at - want))) best = l;
  return best;
}

function linesFor(size: number, full: number, others: Array<[number, number]>): Line[] {
  return [
    { at: EDGE, line: EDGE }, { at: (full - size) / 2, line: full / 2 }, { at: full - size - EDGE, line: full - EDGE },
    ...others.flatMap(([a, w]) => [{ at: a, line: a }, { at: a + w - size, line: a + w }, { at: a + (w - size) / 2, line: a + w / 2 }]),
  ];
}

onShellMounted(({ hosts }) => {
  const layer = el('<div class="ar-layer" hidden><div class="ar-frames"></div><span class="ar-land" hidden></span><span class="ar-line" data-way="x" hidden></span><span class="ar-line" data-way="y" hidden></span></div>');
  const frames = q(layer, '.ar-frames');
  const land = q(layer, '.ar-land');
  const [across, down] = [q(layer, '[data-way="x"]'), q(layer, '[data-way="y"]')];
  const bar = el(`<section class="ar-bar" role="dialog" aria-label="${AR.title}" hidden><div class="ar-say"><strong class="ar-title">${AR.title}</strong><span class="ar-how">${AR.how}</span></div><div class="ar-size"></div><label class="ar-opacity"><span>${AR.opacity}</span></label><div class="ar-hidden" role="group" aria-label="${AR.hidden}"></div><div class="ar-acts"><button class="ui-btn ar-reset" type="button" title="${AR.resetHint}">${icon('layoutReset')}<span>${AR.reset}</span></button><button class="ui-btn ui-btn-primary ar-done" type="button">${icon('check')}<span>${AR.done}</span></button></div></section>`);
  const size = segmented({
    label: AR.size, value: String(settings.value['touch_size'] ?? 'medium'), iconsOnly: true,
    options: (['small', 'medium', 'large'] as const).map((value) => ({ value: value as string, label: TK.size.values[value] ?? value, icon: { small: 'sizeSmall', medium: 'sizeMedium', large: 'sizeLarge' }[value] })),
    onChange: (value) => { void settings.set({ touch_size: value }); },
  });
  const solid = sliderField({
    label: AR.opacity, min: OPACITY_LEAST, max: 100, step: 5, unit: '%', first: 100, value: mine('view_buttons').opacity,
    onInput: showOpacity, onChange: (opacity) => setMine({ view_buttons: { ...mine('view_buttons'), opacity } }),
  });
  q(bar, '.ar-size').append(size.node);
  q(bar, '.ar-opacity').append(solid.node);
  const chips = q(bar, '.ar-hidden');
  const reset = q<HTMLButtonElement>(bar, '.ar-reset');
  hosts.root.append(layer, bar);

  let drag: Drag | null = null;
  let back: HTMLElement | null = null;

  const stand = (node: HTMLElement, b: Box): void => {
    node.style.transform = `translate(${Math.round(b.x)}px, ${Math.round(b.y)}px)`;
    node.style.width = `${Math.round(b.w)}px`;
    node.style.height = `${Math.round(b.h)}px`;
    setAttr(node, 'data-name', b.y < STEP * 3 ? 'below' : 'above');
    setAttr(node, 'data-end', b.x + b.w / 2 > room().w / 2 ? 'yes' : 'no');
  };
  const frameOf = (item: ViewItem): HTMLElement | null => frames.querySelector<HTMLElement>(`[data-item="${item}"]`);

  const paint = (): void => {
    if (!isOn) return;
    const r = roomRect();
    Object.assign(layer.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    bar.style.minHeight = `${Math.max(0, window.innerHeight - r.bottom)}px`;
    const items = present();
    patchList<ViewItem>(frames, items, {
      key: (i) => i,
      create: (i) => {
        const name = AR.names[i] ?? i;
        const node = el(`<div class="ar-frame" role="button" tabindex="0" data-item="${i}" aria-label="${fill(AR.move, { name })}"><span class="ar-name">${icon('move')}<span>${name}</span></span></div>`);
        if (HIDES[i]) node.append(el(`<button class="ar-hide" type="button" title="${fill(AR.hide, { name })}" aria-label="${fill(AR.hide, { name })}">${icon('eyeOff')}</button>`));
        return node;
      },
      update: (node, i) => {
        const b = drag?.item === i ? null : boxOf(i);
        if (b) stand(node, b);
      },
    });
    const gone = OFFERED.filter((s) => showable(s) && !showsNow(s));
    patchList<Show>(chips, gone, {
      key: (s) => s,
      create: (s) => {
        const name = MP.shows.names[s];
        return el(`<button class="ui-btn ar-chip" type="button" data-show="${s}" title="${fill(AR.show, { name })}">${icon('add')}<span>${name}</span></button>`);
      },
      update: () => undefined,
    });
    reset.disabled = !ownSpots() && mine('view_buttons').opacity === 100;
    setHidden(q(bar, '.ar-size'), !items.some((i) => i === 'stick' || i === 'move' || i === 'turn'));
    const asked = String(settings.value['touch_size'] ?? 'medium');
    if (size.value() !== asked) size.set(asked);
    if (solid.value() !== mine('view_buttons').opacity) solid.set(mine('view_buttons').opacity);
  };

  const show = (on: boolean): void => {
    if (on === isOn) return;
    if (on) {
      if (workspace() === 'manual') openWorkspace('build');
      closeHome();
      showSide('');
      back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    } else if (drag) stop(false);
    isOn = on;
    setAttr(hosts.root, 'data-arranging', on ? 'yes' : 'no');
    setHidden(layer, !on);
    setHidden(bar, !on);
    settle();
    paint();
    if (on) q<HTMLButtonElement>(bar, '.ar-done').focus({ preventScroll: true });
    else if (back?.isConnected) back.focus({ preventScroll: true });
  };
  toggle = () => show(!isOn);

  const lines = (x: Line | null, y: Line | null): void => {
    setHidden(across, !x);
    setHidden(down, !y);
    if (x) across.style.transform = `translateX(${Math.round(x.line)}px)`;
    if (y) down.style.transform = `translateY(${Math.round(y.line)}px)`;
  };

  function stop(keep: boolean): void {
    const d = drag;
    if (!d) return;
    drag = null;
    setAttr(d.node, 'data-held', 'no');
    setHidden(land, true);
    lines(null, null);
    if (keep && d.went) keepSpots({ [d.item]: d.land });
    settle();
    paint();
  }

  frames.addEventListener('pointerdown', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.ar-frame');
    if (!node || drag || e.button !== 0 || (e.target as HTMLElement).closest('.ar-hide')) return;
    const item = node.dataset.item as ViewItem;
    const box = boxOf(item);
    if (!box) return;
    e.preventDefault();
    node.focus({ preventScroll: true });
    node.setPointerCapture(e.pointerId);
    const others = present().filter((i) => i !== item).map(boxOf).filter((b) => b !== null);
    drag = { id: e.pointerId, item, node, box, x: e.clientX, y: e.clientY, others, land: box, went: false };
    setAttr(node, 'data-held', 'yes');
  });
  frames.addEventListener('pointermove', (e) => {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    const all = room();
    const raw = { x: d.box.x + e.clientX - d.x, y: d.box.y + e.clientY - d.y };
    const x = near(raw.x, linesFor(d.box.w, all.w, d.others.map((o) => [o.x, o.w])));
    const y = near(raw.y, linesFor(d.box.h, all.h, d.others.map((o) => [o.y, o.h])));
    const keep = (v: number, room_: number, own: number): number => Math.max(0, Math.min(v, room_ - own));
    const b = { ...d.box, x: keep(x?.at ?? raw.x, all.w, d.box.w), y: keep(y?.at ?? raw.y, all.h, d.box.h) };
    d.went = true;
    d.land = nearestFree(b, d.others, all);
    putAt(d.item, b);
    stand(d.node, b);
    const aside = Math.hypot(d.land.x - b.x, d.land.y - b.y) > 1;
    setHidden(land, !aside);
    if (aside) stand(land, d.land);
    lines(aside ? null : x, aside ? null : y);
  });
  frames.addEventListener('pointerup', (e) => { if (e.pointerId === drag?.id) stop(true); });
  frames.addEventListener('pointercancel', (e) => { if (e.pointerId === drag?.id) stop(false); });

  const hide = (item: ViewItem): void => { for (const s of HIDES[item] ?? []) if (showable(s)) setShows(s, false); };
  frames.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.ar-hide');
    const item = b?.closest<HTMLElement>('.ar-frame')?.dataset.item as ViewItem | undefined;
    if (!item) return;
    hide(item);
    q<HTMLButtonElement>(bar, '.ar-done').focus({ preventScroll: true });
  });
  frames.addEventListener('keydown', (e) => {
    const node = e.target as HTMLElement;
    const item = node.dataset.item as ViewItem | undefined;
    const way = WAYS[e.key];
    if (!item || drag) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); if (HIDES[item]) hide(item); return; }
    const box = boxOf(item);
    if (!way || !box || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    const all = room();
    const others = present().filter((i) => i !== item).map(boxOf).filter((b) => b !== null);
    for (let n = 1; n <= FURTHEST; n++) {
      const by = e.shiftKey ? n : n * STEP;
      const want = { ...box, x: Math.max(0, Math.min(box.x + way[0] * by, all.w - box.w)), y: Math.max(0, Math.min(box.y + way[1] * by, all.h - box.h)) };
      const at = nearestFree(want, others, all);
      if (Math.hypot(at.x - want.x, at.y - want.y) > 1) continue;
      if (want.x !== box.x || want.y !== box.y) keepSpots({ [item]: want });
      break;
    }
    frameOf(item)?.focus({ preventScroll: true });
  });

  chips.addEventListener('click', (e) => {
    const what = (e.target as HTMLElement).closest<HTMLElement>('[data-show]')?.dataset.show as Show | undefined;
    if (what) setShows(what, true);
  });
  reset.addEventListener('click', () => {
    setMine({ view_buttons: { ...mine('view_buttons'), opacity: 100 } });
    dropSpots();
    paint();
  });
  q(bar, '.ar-done').addEventListener('click', () => show(false));
  document.addEventListener('keydown', (e) => {
    if (!isOn || e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    if (drag) stop(false);
    else show(false);
  }, true);
  document.addEventListener('keydown', (e) => {
    const at = e.target as Node;
    if (isOn && (at === document.body || layer.contains(at) || bar.contains(at))) e.stopPropagation();
  });

  onSettled(() => { if (isOn && !drag) paint(); });
  onShows(() => { if (isOn) settleSoon(); });
  onWorkspace((id) => { if (isOn && id === 'manual') show(false); });
  setText(q(layer, '.ar-line'), '');
});
