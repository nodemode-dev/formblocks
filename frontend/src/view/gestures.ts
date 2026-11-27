import type { ScreenRect } from './pick';

export interface Mods {
  shift: boolean;
  toggle: boolean;
}

export interface GestureHandlers {
  orbit(dx: number, dy: number): void;
  pan(dx: number, dy: number): void;
  zoomAt(factor: number, x: number, y: number): void;
  focusAt(x: number, y: number): void;
  click(x: number, y: number, mods: Mods): void;
  boxing(rect: ScreenRect | null): void;
  box(rect: ScreenRect, whollyInside: boolean, mods: Mods): void;
  hover(x: number, y: number): void;
  leave(): void;
  enter(): void;
  placing(): boolean;
  place(x: number, y: number, phase: 'move' | 'commit' | 'cancel'): void;
}

type Drag = 'orbit' | 'pan' | 'box' | 'click';

interface Press {
  id: number;
  button: number;
  x: number;
  y: number;
  lastX: number;
  lastY: number;
  kind: Drag;
  moved: boolean;
  mods: Mods;
}

const SLOP = 4;
const WHEEL = 0.0015;

export class Gestures {
  private press: Press | null = null;
  private readonly off: Array<() => void> = [];

  constructor(private readonly el: HTMLElement, private readonly h: GestureHandlers) {
    this.on('pointerdown', (e) => this.down(e as PointerEvent));
    this.on('pointermove', (e) => this.move(e as PointerEvent));
    this.on('pointerup', (e) => this.up(e as PointerEvent));
    this.on('pointercancel', () => this.cancel());
    this.on('pointerleave', () => { if (!this.press) this.h.leave(); });
    this.on('pointerenter', () => this.h.enter());
    this.on('wheel', (e) => this.wheel(e as WheelEvent), { passive: false });
    this.on('contextmenu', (e) => e.preventDefault());
    this.on('auxclick', (e) => { if ((e as MouseEvent).button === 1) e.preventDefault(); });
  }

  dispose(): void {
    for (const f of this.off) f();
    this.off.length = 0;
  }

  private on(type: string, fn: (e: Event) => void, opts?: AddEventListenerOptions): void {
    this.el.addEventListener(type, fn, opts);
    this.off.push(() => this.el.removeEventListener(type, fn, opts));
  }

  private at(e: MouseEvent): { x: number; y: number } {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private down(e: PointerEvent): void {
    if (this.press) return;
    const { x, y } = this.at(e);
    const mods: Mods = { shift: e.shiftKey, toggle: e.ctrlKey || e.metaKey };
    let kind: Drag;
    if (e.button === 2) kind = e.shiftKey ? 'pan' : 'orbit';
    else if (e.button === 1) kind = 'pan';
    else if (e.button === 0 && e.altKey) kind = e.shiftKey ? 'pan' : 'orbit';
    else if (e.button === 0) kind = this.h.placing() ? 'click' : 'box';
    else return;
    this.press = { id: e.pointerId, button: e.button, x, y, lastX: x, lastY: y, kind, moved: false, mods };
    this.el.setPointerCapture(e.pointerId);
    if (e.button === 1) e.preventDefault();
  }

  private move(e: PointerEvent): void {
    const { x, y } = this.at(e);
    const p = this.press;
    if (!p || p.id !== e.pointerId) {
      if (this.h.placing()) this.h.place(x, y, 'move');
      else this.h.hover(x, y);
      return;
    }
    if (!p.moved && Math.hypot(x - p.x, y - p.y) < SLOP) return;
    p.moved = true;
    const dx = x - p.lastX;
    const dy = y - p.lastY;
    p.lastX = x;
    p.lastY = y;
    if (p.kind === 'orbit') this.h.orbit(dx, dy);
    else if (p.kind === 'pan') this.h.pan(dx, dy);
    else if (p.kind === 'box') this.h.boxing(this.rect(p, x, y));
    else if (p.kind === 'click' && this.h.placing()) this.h.place(x, y, 'move');
  }

  private up(e: PointerEvent): void {
    const p = this.press;
    if (!p || p.id !== e.pointerId) return;
    this.press = null;
    if (this.el.hasPointerCapture(e.pointerId)) this.el.releasePointerCapture(e.pointerId);
    const { x, y } = this.at(e);
    if (p.kind === 'box' && p.moved) {
      this.h.boxing(null);
      this.h.box(this.rect(p, x, y), x >= p.x, p.mods);
      return;
    }
    if (p.moved && p.kind !== 'click') return;
    if (p.button === 0 && !e.altKey) {
      if (this.h.placing()) this.h.place(x, y, 'commit');
      else this.h.click(x, y, p.mods);
    } else if (p.button === 1) {
      this.h.focusAt(x, y);
    } else if (p.button === 2 && this.h.placing()) {
      this.h.place(x, y, 'cancel');
    }
  }

  private cancel(): void {
    if (this.press?.kind === 'box') this.h.boxing(null);
    this.press = null;
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const { x, y } = this.at(e);
    const scale = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    const dy = e.deltaY * scale;
    const dx = e.deltaX * scale;
    const pad = e.deltaMode === 0 && !e.ctrlKey && (dx !== 0 || dy % 1 !== 0 || Math.abs(dy) < 16);
    if (pad) {
      if (e.shiftKey) this.h.pan(-dx, -dy);
      else this.h.orbit(-dx, -dy);
      return;
    }
    this.h.zoomAt(Math.exp(dy * (e.ctrlKey ? WHEEL * 6 : WHEEL)), x, y);
  }

  private rect(p: Press, x: number, y: number): ScreenRect {
    return { x0: Math.min(p.x, x), y0: Math.min(p.y, y), x1: Math.max(p.x, x), y1: Math.max(p.y, y) };
  }
}
