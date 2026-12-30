import { el, setAttr, setClass } from '../dom';
import { panelRow, segmented, selectField, sliderField, toggleField, type Choice, type Control } from '../panel-parts';
import { roving, settleRoving } from '../roving';
import { MN } from '../manual-strings';
import { book } from './book';

const NINE = ['top-left', 'top', 'top-right', 'left', 'centre', 'right', 'bottom-left', 'bottom', 'bottom-right'];

/** Every control bound to a value of the style: read on each change of the look, written where it is let go. */
const bound: Array<() => void> = [];
export function repaintControls(): void { for (const fn of bound) fn(); }
export function follow(fn: () => void): void { bound.push(fn); fn(); }

const bind = <V>(c: Control<V>, read: () => V | undefined): Control<V> => {
  follow(() => {
    const v = read();
    if (v !== undefined && v !== null && v !== c.value()) c.set(v);
  });
  return c;
};

export interface RangeOf { min: number; max: number; step?: number; unit?: string; to?: (v: number) => unknown; from?: (v: number) => number }

export function valueSlider(label: string, path: string, o: RangeOf): HTMLElement {
  const out = o.to ?? ((v: number): unknown => v);
  const back = o.from ?? ((v: number): number => v);
  const c = sliderField({ label, min: o.min, max: o.max, step: o.step ?? 1, unit: o.unit, value: o.min, onInput: (v) => book.set(path, out(v), false), onChange: (v) => book.set(path, out(v)) });
  return panelRow(label, bind(c, () => { const v = Number(book.value(path)); return Number.isFinite(v) ? back(v) : undefined; })).node;
}

export function valueToggle(label: string, path: string, note?: string): HTMLElement {
  return panelRow(label, bind(toggleField({ label, value: false, onChange: (on) => book.set(path, on) }), () => book.value(path) === true), note ? { note } : {}).node;
}

export function valueChoice(label: string, path: string, options: Choice<string>[], stack = false): HTMLElement {
  return panelRow(label, bind(segmented({ label, options, value: options[0]?.value ?? '', onChange: (v) => book.set(path, v) }), () => book.value<string>(path)), { stack }).node;
}

export function valueSelect(label: string, path: string, options: Array<{ value: string; label: string }>, read?: () => string): HTMLElement {
  return panelRow(label, bind(selectField({ label, options, value: options[0]?.value ?? '', onChange: (v) => book.set(path, v) }), read ?? (() => book.value<string>(path)))).node;
}

/** Nine small squares for the nine places of a page. */
export function placeField(label: string, path: string, allowed: string[] = NINE.filter((p) => p !== 'centre'), same: Record<string, string> = {}): HTMLElement {
  const node = el(`<div class="ui-mn-nine" role="radiogroup" aria-label="${label}"></div>`);
  const cells = NINE.map((p) => {
    const b = el<HTMLButtonElement>(`<button type="button" role="radio" title="${MN.places[p] ?? p}" aria-label="${MN.places[p] ?? p}"></button>`);
    b.dataset.place = p;
    b.disabled = !allowed.includes(p);
    return b;
  });
  node.append(...cells);
  const usable = cells.filter((c) => !c.disabled);
  const choose = (b: HTMLElement): void => book.set(path, b.dataset.place);
  node.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (b && !b.disabled) choose(b);
  });
  roving(node, () => usable, choose);
  follow(() => {
    const now = book.value<string | number[]>(path);
    const at = typeof now === 'string' ? same[now] ?? now : null;
    for (const c of cells) {
      const on = c.dataset.place === at;
      setClass(c, 'is-on', on);
      setAttr(c, 'aria-checked', String(on));
    }
    settleRoving(usable, usable.find((c) => c.dataset.place === at));
  });
  return panelRow(label, node).node;
}

/** A small cube that is dragged to turn and tilt the model on every picture. */
export function cubeField(): HTMLElement {
  const node = el(`<div class="ui-mn-angle"><div class="ui-mn-cube" role="group" tabindex="0" aria-label="${MN.cube}" title="${MN.cube}"><div class="ui-mn-cube-box"><i data-f="front">${MN.views.front}</i><i data-f="back">${MN.views.back}</i><i data-f="left">${MN.views.left}</i><i data-f="right">${MN.views.right}</i><i data-f="top">${MN.views.top}</i><i data-f="under"></i></div></div><div class="ui-mn-angle-rows"></div></div>`);
  const cube = node.firstElementChild as HTMLElement;
  const box = cube.firstElementChild as HTMLElement;
  const now = { turn: -45, tilt: 31 };
  const paint = (): void => { box.style.transform = `rotateX(${-now.tilt}deg) rotateY(${-now.turn}deg)`; };
  const wrap = (v: number): number => ((v + 540) % 360) - 180;
  const set = (turn: number, tilt: number, done: boolean): void => {
    now.turn = Math.round(wrap(turn));
    now.tilt = Math.round(Math.max(-90, Math.min(90, tilt)));
    paint();
    turnBy.set(now.turn);
    tiltBy.set(now.tilt);
    book.merge({ angle: { turn: now.turn, tilt: now.tilt }, flat: false, ...(['step', 'current'].includes(book.value<string>('view') ?? '') ? { view: 'corner' } : {}) }, done);
  };
  const turnBy = sliderField({ label: MN.turn, min: -180, max: 180, value: now.turn, unit: '°', first: -45, onInput: (v) => { now.turn = v; paint(); }, onChange: (v) => set(v, now.tilt, true) });
  const tiltBy = sliderField({ label: MN.tilt, min: -90, max: 90, value: now.tilt, unit: '°', first: 31, onInput: (v) => { now.tilt = v; paint(); }, onChange: (v) => set(now.turn, v, true) });
  (node.lastElementChild as HTMLElement).append(panelRow(MN.turn, turnBy).node, panelRow(MN.tilt, tiltBy).node);
  let from: { x: number; y: number; turn: number; tilt: number; id: number } | null = null;
  cube.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    cube.focus({ preventScroll: true });
    cube.setPointerCapture(e.pointerId);
    from = { x: e.clientX, y: e.clientY, ...now, id: e.pointerId };
  });
  cube.addEventListener('pointermove', (e) => {
    if (!from || e.pointerId !== from.id) return;
    now.turn = Math.round(wrap(from.turn - (e.clientX - from.x)));
    now.tilt = Math.round(Math.max(-90, Math.min(90, from.tilt + (e.clientY - from.y))));
    paint();
    turnBy.set(now.turn);
    tiltBy.set(now.tilt);
  });
  const up = (): void => {
    if (!from) return;
    const moved = from.turn !== now.turn || from.tilt !== now.tilt;
    from = null;
    if (moved) set(now.turn, now.tilt, true);
  };
  cube.addEventListener('pointerup', up);
  cube.addEventListener('pointercancel', up);
  cube.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: [5, 0], ArrowRight: [-5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    set(now.turn + (by[0] ?? 0), now.tilt + (by[1] ?? 0), true);
  });
  follow(() => {
    if (from) return;
    const own = book.value<{ turn: number; tilt: number } | null>('angle');
    const view = book.value<string>('view') ?? 'corner';
    const [turn, tilt] = own ? [own.turn, own.tilt] : (book.value('flat') ? FLAT[view] : undefined) ?? ANGLES[view] ?? [-45, 31];
    now.turn = Math.round(wrap(turn));
    now.tilt = Math.round(tilt);
    turnBy.set(now.turn);
    tiltBy.set(now.tilt);
    paint();
  });
  return node;
}

export const ANGLES: Record<string, [number, number]> = { corner: [-45, 31], 'back-corner': [135, 31], front: [-12, 12], back: [168, 12], left: [-78, 12], right: [78, 12], top: [0, 90] };
const FLAT: Record<string, [number, number]> = { front: [0, 0], back: [180, 0], left: [-90, 0], right: [90, 0], top: [0, 90] };
