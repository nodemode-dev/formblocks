import { api } from '../../io/api';
import { XT } from '../extra-strings';
import { MN } from '../manual-strings';
import { el, patchList, q, setClass } from '../dom';
import { notice, noticeError } from '../notice';
import { book } from './book';
import type { Stage } from './stage';
import type { Picked, Point, Rect, Thing, Where } from './types';

const START_PX = 4;
const TAIL = 60;

interface Spot { step: number | null; submodel: string | null; part: string | null; spot: number[] | null; where: Where | null; around: Rect | null; scale: number | null }

const pickAt = async (at: Point): Promise<Spot> => (await api.run('manual.pick', { ...book.lookParams(), page: book.current, x: at[0], y: at[1] })).result as Spot;

/** Works on the model inside a page's picture: single parts, and arrows of the person's own. */
export class Hands {
  private readonly layer = el('<div class="ui-mn-hands" aria-hidden="true"><div class="ui-mn-boxes"></div><svg><line/></svg></div>');
  private readonly boxes = q(this.layer, '.ui-mn-boxes');
  private readonly rope = q<SVGLineElement>(this.layer, 'line');
  private busy = false;
  private asked = 0;

  constructor(private readonly stage: Stage) {
    stage.paper.append(this.layer);
    book.on('picked', () => this.paint());
    book.on('sheet', () => { void this.follow(); });
    book.on('arm', () => setClass(stage.node, 'is-parts', book.arm === 'parts'));
  }

  private point(e: { clientX: number; clientY: number }): Point {
    const box = this.stage.paper.getBoundingClientRect();
    return [(e.clientX - box.left) / this.stage.scale, (e.clientY - box.top) / this.stage.scale];
  }

  paint(): void {
    const k = this.stage.scale;
    patchList(this.boxes, book.picked?.parts ?? [], {
      key: (p) => p.id,
      create: () => el('<i></i>'),
      update: (n, p) => {
        const [x, y, w, h] = p.around;
        Object.assign(n.style, { left: `${x * k}px`, top: `${y * k}px`, width: `${w * k}px`, height: `${h * k}px` });
      },
    });
    if (!this.busy) this.boxes.style.transform = '';
  }

  /** The page was laid out again: where the picked parts are on it now. */
  private async follow(): Promise<void> {
    const p = book.picked;
    if (!p) return;
    const mine = ++this.asked;
    try {
      const found = (await api.run('manual.part_places', { ...book.lookParams(), page: book.current, ids: p.parts.map((x) => x.id) })).result as { places: Array<{ id: string; step: number; submodel: string | null; where: Where; scale: number; around: Rect }> };
      if (mine !== this.asked || this.busy || book.picked !== p) return;
      const here = found.places.filter((x) => x.step === p.step && (x.submodel ?? null) === p.submodel && x.where === p.where);
      book.pickParts({ ...p, scale: here[0]?.scale ?? p.scale, parts: here.map((x) => ({ id: x.id, around: x.around })) });
    } catch { /* the page is asked for again with the next change */ }
  }

  private line(from: Point | null, to: Point = [0, 0]): void {
    const svg = this.rope.parentElement as unknown as SVGElement;
    svg.classList.toggle('is-on', from !== null);
    if (!from) return;
    const k = this.stage.scale;
    const ends = { x1: from[0] * k, y1: from[1] * k, x2: to[0] * k, y2: to[1] * k };
    for (const [name, v] of Object.entries(ends)) this.rope.setAttribute(name, String(v));
  }

  /** Follows one press until it is let go; answers where it went, or null when it was called off. */
  private press(e: PointerEvent, moved: (by: Point, now: Point) => void): Promise<{ at: Point; by: Point; moved: boolean; free: boolean } | null> {
    e.preventDefault();
    const start = this.point(e);
    let far = false;
    return new Promise((resolve) => {
      const move = (m: PointerEvent): void => {
        if (m.pointerId !== e.pointerId) return;
        far ||= Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) >= START_PX;
        if (!far) return;
        const now = this.point(m);
        moved([now[0] - start[0], now[1] - start[1]], now);
      };
      const end = (m: PointerEvent | KeyboardEvent): void => {
        if (m instanceof KeyboardEvent ? m.key !== 'Escape' : m.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', move, true);
        for (const type of ['pointerup', 'pointercancel'] as const) window.removeEventListener(type, end, true);
        window.removeEventListener('keydown', end, true);
        if (m instanceof KeyboardEvent) { m.preventDefault(); m.stopPropagation(); }
        if (!(m instanceof PointerEvent) || m.type !== 'pointerup') { resolve(null); return; }
        const at = this.point(m);
        resolve({ at, by: [at[0] - start[0], at[1] - start[1]], moved: far, free: m.altKey || m.ctrlKey });
      };
      window.addEventListener('pointermove', move, true);
      for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, end, true);
      window.addEventListener('keydown', end, true);
    });
  }

  async part(e: PointerEvent): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const at = this.point(e);
    const add = e.shiftKey || e.metaKey || e.ctrlKey;
    let by: Point = [0, 0];
    const show = (): void => { this.boxes.style.transform = `translate(${by[0] * this.stage.scale}px, ${by[1] * this.stage.scale}px)`; };
    const pressed = this.press(e, (b) => { by = b; show(); });
    try {
      const got = await pickAt(at);
      const before = book.picked;
      if (!got.part || got.step === null || !got.around || !got.where) {
        const end = await pressed;
        if (end && !end.moved && !add) book.pickParts(null);
        return;
      }
      const same = before && before.step === got.step && before.submodel === (got.submodel ?? null) && before.where === got.where ? before : null;
      const held = same?.parts.some((p) => p.id === got.part) ?? false;
      const mine = { id: got.part, around: got.around };
      const next: Picked = { step: got.step, submodel: got.submodel ?? null, where: got.where, scale: got.scale ?? 1, parts: held && same ? same.parts : add && same ? [...same.parts, mine] : [mine] };
      book.pickParts(next);
      show();
      const end = await pressed;
      if (!end) return;
      if (!end.moved) {
        if (held && add) book.pickParts({ ...next, parts: next.parts.filter((p) => p.id !== got.part) });
        else if (held && next.parts.length > 1) book.pickParts({ ...next, parts: [mine] });
        return;
      }
      const screen = [end.by[0] / next.scale, -end.by[1] / next.scale];
      await book.withPicked('manual.part_move', { screen, where: next.where, ...(end.free ? { loose: true } : {}) });
    } catch (err) {
      noticeError(err);
    } finally {
      this.busy = false;
      this.paint();
    }
  }

  async arrow(e: PointerEvent): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const from = this.point(e);
    try {
      const end = await this.press(e, (_by, now) => this.line(from, now));
      this.line(null);
      if (!end) return;
      const got = await pickAt(end.at);
      if (!got.spot || got.step === null || !got.scale || got.where !== 'picture') { notice(MN.missed); return; }
      const screen = end.moved ? [-end.by[0] / got.scale, end.by[1] / got.scale] : [TAIL / got.scale, TAIL / got.scale];
      const found = await book.change('manual.arrow_add', { step: got.step, tip: got.spot, screen }, got.submodel);
      const n = found?.steps[got.step - 1]?.arrows.length;
      if (!n) return;
      book.setArm(null);
      book.choose({ key: `arrow|${got.step}|${got.submodel ?? ''}|${n}`, el: 'arrow', step: got.step, submodel: got.submodel, n, auto: false, about: [], rect: [...end.at, 0, 0], zoomed: null });
    } catch (err) {
      noticeError(err);
    } finally {
      this.line(null);
      this.busy = false;
    }
  }

  /** Drags an arrow, or one end of it: which is 'from', 'to' or empty for all of it. */
  async shift(e: PointerEvent, t: Thing, which: string): Promise<void> {
    const ends = t.ends;
    const scale = book.page()?.items.find((i) => i.main && i.step === t.step && (i.submodel ?? null) === t.submodel)?.scaled;
    if (this.busy || !ends || !scale) return;
    this.busy = true;
    const moved = (by: Point): [Point, Point] => [which === 'to' ? ends[0] : [ends[0][0] + by[0], ends[0][1] + by[1]], which === 'from' ? ends[1] : [ends[1][0] + by[0], ends[1][1] + by[1]]];
    try {
      const end = await this.press(e, (by) => this.line(...moved(by)));
      this.line(null);
      if (!end?.moved) return;
      const by = [end.by[0] / scale, -end.by[1] / scale];
      await book.change('manual.arrow_set', { step: t.step, arrow: t.n, ...(which === 'to' ? {} : { tail_by: by }), ...(which === 'from' ? {} : { tip_by: by }) }, t.submodel);
    } finally {
      this.line(null);
      this.busy = false;
    }
  }
}

export const armedHint = (): string => (book.arm === 'parts' ? XT.manual.pickParts : book.arm === 'arrow' ? XT.manual.pickArrow : '');
