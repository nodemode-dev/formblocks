import { el, q, setClass, setHidden } from '../dom';
import { notice, noticeError } from '../notice';
import { api } from '../../io/api';
import { MN } from '../manual-strings';
import { book } from './book';
import type { Hands } from './hands';
import type { Stage } from './stage';
import type { Place, Rect, Thing } from './types';

const START_PX = 4;
const SNAP_PX = 9;
const NUDGE = 4;
const STOPS = [0, 0.5, 1];
const NAMES = [['top-left', 'top', 'top-right'], ['left', 'centre', 'right'], ['bottom-left', 'bottom', 'bottom-right']];
const SIZED = new Set(['picture', 'parts', 'number', 'sub', 'detail', 'note', 'page_number', 'title']);
export const canMove = (t: Thing): boolean => (t.step !== null && t.el !== 'arrow') || t.el === 'page_number' || t.el === 'title';
export const canSize = (t: Thing): boolean => SIZED.has(t.el);
const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

interface Drag { thing: Thing; pointer: number; x: number; y: number; handle: string; moved: boolean; room: Rect; rect: Rect; place: Place | null; grow: number }

/** Moves and sizes what is on the page under the pointer at once; the engine hears of it when it is let go. */
export class Mover {
  private drag: Drag | null = null;
  private after: (() => void) | null = null;
  private readonly guides = el('<div class="ui-mn-guides" aria-hidden="true"><i data-g="x" hidden></i><i data-g="y" hidden></i><svg><line/></svg></div>');
  private readonly gx = q(this.guides, '[data-g="x"]');
  private readonly gy = q(this.guides, '[data-g="y"]');
  private readonly rope = q<SVGLineElement>(this.guides, 'line');

  constructor(private readonly stage: Stage, private readonly marks: HTMLElement, private readonly hands: Hands) {
    stage.paper.append(this.guides);
    marks.addEventListener('pointerdown', (e) => this.down(e));
    marks.addEventListener('pointermove', (e) => this.move(e));
    marks.addEventListener('pointerup', (e) => this.up(e, true));
    marks.addEventListener('pointercancel', (e) => this.up(e, false));
    marks.addEventListener('click', (e) => {
      const t = this.at(e.target);
      if (t && e.detail === 0 && book.arm === null) book.choose(t);
    });
    marks.addEventListener('focusin', (e) => {
      const t = this.at(e.target);
      if (t && !this.drag && (e.target as HTMLElement).matches(':focus-visible')) book.choose(t);
    });
    stage.scroll.addEventListener('pointerdown', (e) => {
      if (this.at(e.target) || e.button !== 0) return;
      if (book.arm) void this.spot(e);
      else book.choose(null);
    });
    stage.scroll.addEventListener('keydown', (e) => this.key(e));
  }

  get busy(): boolean { return this.drag?.moved === true; }

  later(fn: () => void): void { this.after = fn; }

  private at(target: EventTarget | null): Thing | null {
    const key = target instanceof Element ? target.closest<HTMLElement>('.ui-mn-mark')?.dataset.key : undefined;
    return key ? this.stage.thing(key) : null;
  }

  private point(e: { clientX: number; clientY: number }): [number, number] {
    const box = this.stage.paper.getBoundingClientRect();
    return [(e.clientX - box.left) / this.stage.scale, (e.clientY - box.top) / this.stage.scale];
  }

  private roomOf(t: Thing): Rect {
    const own = book.page()?.rooms.find((r) => r.step === t.step && r.submodel === t.submodel)?.room;
    if (own) return own;
    const m = book.sheet?.margin ?? 0;
    const [w, h] = book.size;
    return [m, m, w - 2 * m, h - 2 * m];
  }

  private down(e: PointerEvent): void {
    const thing = this.at(e.target);
    if (!thing || e.button !== 0 || this.drag) return;
    if (book.arm) { void this.spot(e); return; }
    const handle = (e.target as HTMLElement).dataset.h ?? '';
    const node = (e.target as Element).closest<HTMLElement>('.ui-mn-mark') as HTMLElement;
    book.choose(thing);
    if (e.pointerType === 'mouse') e.preventDefault();
    node.focus({ preventScroll: true });
    if (thing.el === 'arrow') { void this.hands.shift(e, thing, handle); return; }
    node.setPointerCapture(e.pointerId);
    this.drag = { thing, pointer: e.pointerId, x: e.clientX, y: e.clientY, handle, moved: false, room: this.roomOf(thing), rect: thing.rect, place: null, grow: 1 };
  }

  private node(t: Thing): HTMLElement | null { return this.marks.querySelector<HTMLElement>(`[data-key="${CSS.escape(t.key)}"]`); }

  private move(e: PointerEvent): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.moved) {
      if (Math.hypot(dx, dy) < START_PX || !(d.handle ? canSize(d.thing) : canMove(d.thing))) return;
      d.moved = true;
      setClass(this.stage.node, 'is-moving', true);
      for (const n of this.stage.view()?.nodes(d.thing.key) ?? []) setClass(n, 'is-loose', !n.classList.contains('is-held'));
    }
    const k = this.stage.scale;
    if (d.handle) this.size(d, dx / k, dy / k);
    else this.shift(d, dx / k, dy / k, e.altKey || e.ctrlKey);
  }

  private shift(d: Drag, dx: number, dy: number, loose: boolean): void {
    const [x0, y0, w, h] = d.thing.rect;
    const [rx, ry, rw, rh] = d.room;
    const free = [Math.max(0, rw - w), Math.max(0, rh - h)] as const;
    const put = (from: number, by: number, low: number, spare: number): { at: number; stop: number | null } => {
      const at = clamp(from + by, low, low + spare);
      if (loose) return { at, stop: null };
      const stop = STOPS.find((s) => Math.abs(low + s * spare - at) * this.stage.scale < SNAP_PX);
      return stop === undefined ? { at, stop: null } : { at: low + stop * spare, stop };
    };
    const a = put(x0, dx, rx, free[0]);
    const b = put(y0, dy, ry, free[1]);
    if (d.thing.step === null) {
      const right = a.at + w / 2 > rx + (rw * 2) / 3;
      const left = a.at + w / 2 < rx + rw / 3;
      d.place = `${b.at + h / 2 < ry + rh / 2 ? 'top' : 'bottom'}${left ? '-left' : right ? '-right' : ''}`;
    } else if (a.stop !== null && b.stop !== null && !(a.stop === 0.5 && b.stop === 0.5 && d.thing.el !== 'picture')) {
      d.place = NAMES[b.stop * 2]?.[a.stop * 2] ?? 'centre';
    } else if (d.thing.el === 'picture') d.place = [(a.at + w / 2 - rx) / rw, (b.at + h / 2 - ry) / rh].map((v) => clamp(Number(v.toFixed(4)), 0, 1)) as [number, number];
    else d.place = [free[0] ? (a.at - rx) / free[0] : 0, free[1] ? (b.at - ry) / free[1] : 0].map((v) => clamp(Number(v.toFixed(4)), 0, 1)) as [number, number];
    d.rect = [a.at, b.at, w, h];
    const from = d.thing.drawn ?? d.thing.rect;
    this.show(d, `translate(${a.at - from[0]}px, ${b.at - from[1]}px)`);
    const mark = this.node(d.thing);
    if (mark) Object.assign(mark.style, { left: `${a.at * this.stage.scale}px`, top: `${b.at * this.stage.scale}px` });
    this.guide(this.gx, a.stop === null ? null : rx + a.stop * rw, true);
    this.guide(this.gy, b.stop === null ? null : ry + b.stop * rh, false);
  }

  private size(d: Drag, dx: number, dy: number): void {
    const [x, y, w, h] = d.thing.rect;
    const sx = d.handle.includes('w') ? -1 : 1;
    const sy = d.handle.includes('n') ? -1 : 1;
    const long = Math.hypot(w, h) || 1;
    const by = (sx * dx * w + sy * dy * h) / (long * long);
    d.grow = clamp(1 + by, 0.25, 5);
    const [ox, oy] = [sx < 0 ? x + w : x, sy < 0 ? y + h : y];
    d.rect = [sx < 0 ? ox - w * d.grow : x, sy < 0 ? oy - h * d.grow : y, w * d.grow, h * d.grow];
    for (const n of this.stage.view()?.nodes(d.thing.key) ?? []) {
      if (!n.classList.contains('is-held')) continue;
      n.style.transformOrigin = `${ox - n.offsetLeft}px ${oy - n.offsetTop}px`;
    }
    this.show(d, `scale(${d.grow})`);
    const mark = this.node(d.thing);
    const k = this.stage.scale;
    if (mark) Object.assign(mark.style, { left: `${d.rect[0] * k}px`, top: `${d.rect[1] * k}px`, width: `${d.rect[2] * k}px`, height: `${d.rect[3] * k}px` });
  }

  private show(d: Drag, look: string): void {
    for (const n of this.stage.view()?.nodes(d.thing.key) ?? []) if (n.classList.contains('is-held')) n.style.transform = look;
    this.tie(d);
  }

  /** The line from a detail or note to its spot follows while the box moves. */
  private tie(d: Drag): void {
    const items = book.page()?.items.filter((i) => i.step === d.thing.step && i.submodel === d.thing.submodel && i.el === d.thing.el && (i.detail ?? i.note) === d.thing.n) ?? [];
    const ring = items.find((i) => i.ring && i.rect)?.rect;
    const tip = items.find((i) => i.kind === 'arrow')?.to;
    const target = ring ? [ring[0] + ring[2] / 2, ring[1] + ring[3] / 2] : tip;
    this.rope.parentElement?.classList.toggle('is-on', !!target);
    if (!target) return;
    const k = this.stage.scale;
    const [x, y, w, h] = d.rect;
    const [cx, cy] = [x + w / 2, y + h / 2];
    const [vx, vy] = [(target[0] ?? 0) - cx, (target[1] ?? 0) - cy];
    const reach = Math.min(1, Math.min(vx ? w / 2 / Math.abs(vx) : 9, vy ? h / 2 / Math.abs(vy) : 9));
    const set = (name: string, v: number): void => this.rope.setAttribute(name, String(v * k));
    set('x1', target[0] ?? 0);
    set('y1', target[1] ?? 0);
    set('x2', cx + vx * reach);
    set('y2', cy + vy * reach);
  }

  private guide(line: HTMLElement, at: number | null, across: boolean): void {
    setHidden(line, at === null);
    if (at !== null) line.style[across ? 'left' : 'top'] = `${at * this.stage.scale}px`;
  }

  private up(e: PointerEvent, keep: boolean): void {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    this.finish(d, keep);
  }

  private finish(d: Drag, keep: boolean): void {
    this.drag = null;
    setClass(this.stage.node, 'is-moving', false);
    this.guide(this.gx, null, true);
    this.guide(this.gy, null, false);
    this.rope.parentElement?.classList.remove('is-on');
    const after = this.after;
    this.after = null;
    if (!d.moved) return;
    if (!keep) {
      for (const n of this.stage.view()?.nodes(d.thing.key) ?? []) { n.style.transform = ''; setClass(n, 'is-loose', false); }
      this.stage.paintMarks();
      after?.();
      return;
    }
    d.thing.drawn ??= d.thing.rect;
    d.thing.rect = d.rect;
    if (d.handle) resize({ ...d.thing, rect: d.thing.drawn }, d.grow, d.room);
    else if (d.place) put(d.thing, d.place);
  }

  private key(e: KeyboardEvent): void {
    if (e.key === 'Escape' && this.drag) {
      e.preventDefault();
      this.finish(this.drag, false);
      return;
    }
    if (e.key === 'Escape' && (book.arm || book.chosen)) {
      e.preventDefault();
      if (book.arm) book.setArm(null);
      else book.choose(null);
      return;
    }
    const t = book.chosen;
    if (!t || e.ctrlKey || e.metaKey || !this.at(e.target)) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removeThing(t);
      return;
    }
    if ((e.key === '+' || e.key === '=' || e.key === '-') && canSize(t)) {
      e.preventDefault();
      e.stopPropagation();
      resize(t, e.key === '-' ? 0.9 : 1.1, this.roomOf(t));
      return;
    }
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!by || !canMove(t)) return;
    e.preventDefault();
    e.stopPropagation();
    const far = t.step === null ? 1000 : e.shiftKey ? NUDGE * 6 : NUDGE;
    const d: Drag = { thing: t, pointer: -1, x: 0, y: 0, handle: '', moved: true, room: this.roomOf(t), rect: t.rect, place: null, grow: 1 };
    this.drag = d;
    this.shift(d, (by[0] ?? 0) * far, (by[1] ?? 0) * far, t.step !== null);
    this.finish(d, true);
  }

  private async spot(e: PointerEvent): Promise<void> {
    e.preventDefault();
    const arm = book.arm;
    if (arm === 'parts' || arm === 'arrow') { await (arm === 'parts' ? this.hands.part(e) : this.hands.arrow(e)); return; }
    const [x, y] = this.point(e);
    try {
      const got = (await api.run('manual.pick', { ...book.lookParams(), page: book.current, x, y })).result as { spot: number[] | null; step: number | null; submodel: string | null };
      if (!got.spot || got.step === null) { notice(MN.missed); return; }
      book.setArm(null);
      const where = { step: got.step, spot: got.spot };
      const found = arm === 'note' ? await book.change('manual.note_add', { ...where, text: MN.noteFirst }, got.submodel) : await book.change('manual.detail_add', where, got.submodel);
      const made = found?.steps[got.step - 1];
      const n = (arm === 'note' ? made?.notes : made?.details)?.length;
      if (n) book.choose({ key: `${arm}|${got.step}|${got.submodel ?? ''}|${n}`, el: arm ?? 'detail', step: got.step, submodel: got.submodel, n, auto: false, about: [], rect: [x, y, 0, 0], zoomed: null });
    } catch (err) {
      noticeError(err);
    }
  }
}

function put(t: Thing, place: Place): void {
  if (t.el === 'detail' || t.el === 'note') void book.callout(t, typeof place === 'string' ? { place } : { at: place });
  else book.arrange(t, t.step === null ? 'every' : book.scope, { place });
}

export function resize(t: Thing, grow: number, room: Rect): void {
  const of = (field: string, first: number): number => Number(book.layoutValue<number>(t, field) ?? first);
  const every = book.scope === 'every' || t.step === null;
  const tidy = (v: number, low: number, high: number, places = 1): number => clamp(Number(v.toFixed(places)), low, high);
  if (t.el === 'picture') {
    if (every) book.arrange(t, 'every', { size: tidy(of('size', 88) * grow, 50, 100, 0) });
    else void book.change('manual.step_view', { step: t.step, zoom: tidy(of('zoom', 1) * grow, 0.4, 4, 2) }, t.submodel);
  } else if (t.el === 'parts') {
    const wide = (t.rect[2] * grow * 100) / room[2] + 2;
    book.arrange(t, book.scope, { picture: tidy(of('picture', 54) * grow, 16, 160), count: tidy(of('count', 12) * Math.sqrt(grow), 6, 36), size: tidy(Math.max(of('size', 45), wide), 15, 100, 0) });
  } else if (t.el === 'number') book.arrange(t, book.scope, { size: tidy(of('size', 44) * grow, 8, 140) });
  else if (t.el === 'sub') book.arrange(t, book.scope, { size: tidy(of('size', 32) * grow, 12, 60, 0) });
  else if (t.el === 'detail') void book.callout(t, { size: tidy((Math.min(t.rect[2], t.rect[3]) * grow * 100) / Math.min(room[2], room[3]), 10, 60, 0) });
  else if (t.el === 'note') book.set('layout.notes.size', tidy(Number(book.value('layout.notes.size') ?? 10) * grow, 6, 28));
  else book.arrange(t, 'every', { size: tidy(of('size', 9) * grow, 5, 36) });
}

export function removeThing(t: Thing): void {
  if (t.el === 'detail' && t.auto) book.set('auto_details', false);
  else if (t.el === 'detail' || t.el === 'note' || t.el === 'arrow') void book.change(`manual.${t.el}_remove`, { step: t.step, [t.el]: t.n }, t.submodel);
  else if (t.el === 'parts' && t.step !== null) void book.change('manual.layout_page', { step: t.step, parts_list: false }, t.submodel);
}
