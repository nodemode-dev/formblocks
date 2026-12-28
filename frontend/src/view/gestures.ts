import type { PointerRay } from './doc-types';
import { hidePort, paintPort } from './click-hub';
import { dragPort, holdingCopies, setDragDisplay, showDragGhosts, type DragGhost, type DragSession } from './drag-hub';
import type { ScreenRect } from './pick';
import { touchFeel } from './touch-hub';
import { shiftsPivot } from './turn-hub';
import { WheelReader } from './wheel-kind';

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
  partAt?(x: number, y: number): string | null;
  rayAt?(x: number, y: number): PointerRay;
  showDrag?(ghosts: DragGhost[] | null, moving: boolean): void;
  ringAt?(x: number, y: number): number | null;
  turn?(phase: TurnPhase, ring: number, x: number, y: number, free: boolean): boolean;
  handleAt?(x: number, y: number): number | null;
  byFinger?(): boolean;
  handle?(phase: 'begin' | 'move' | 'drop' | 'cancel' | 'tap', index: number, x: number, y: number): boolean;
  turnsView?(): boolean;
  menu?(x: number, y: number, clientX: number, clientY: number): void;
}

export type TurnPhase = 'begin' | 'move' | 'drop' | 'cancel' | 'point';

type Drag = 'orbit' | 'pan' | 'box' | 'click' | 'part' | 'ring' | 'handle' | 'paint' | 'spent';

const live = (p: { session: DragSession | null; kind: Drag; moved: boolean }): boolean => p.session !== null || (p.moved && (p.kind === 'box' || p.kind === 'ring' || p.kind === 'handle'));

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
  grab: string | null;
  copy: boolean;
  free: boolean;
  session: DragSession | null;
  ring: number;
  painted: Set<string>;
}

const SLOP = 4;
const PULL = 6;
const WHEEL = 0.0015;

export class Gestures {
  private press: Press | null = null;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private pinch: { d: number; mx: number; my: number } | null = null;
  private lastX = 0;
  private lastY = 0;
  private readonly roll = new WheelReader();
  private readonly off: Array<() => void> = [];

  constructor(private readonly el: HTMLElement, private readonly h: GestureHandlers) {
    this.on('pointerdown', (e) => this.down(e as PointerEvent));
    this.on('pointermove', (e) => this.move(e as PointerEvent));
    this.on('pointerup', (e) => this.up(e as PointerEvent));
    this.on('pointercancel', () => this.cancel());
    this.on('pointerleave', () => {
      if (this.press) return;
      this.h.leave();
      if (holdingCopies()) showDragGhosts(null);
    });
    this.on('pointerenter', () => this.h.enter());
    this.on('wheel', (e) => this.wheel(e as WheelEvent), { passive: false });
    this.on('contextmenu', (e) => e.preventDefault());
    this.on('auxclick', (e) => { if ((e as MouseEvent).button === 1) e.preventDefault(); });
    this.on('mousedown', (e) => { if ((e as MouseEvent).button === 1) e.preventDefault(); });
    this.on('mouseup', (e) => { if ((e as MouseEvent).button === 1) e.preventDefault(); });
    const key = (e: KeyboardEvent): void => this.key(e);
    const blur = (): void => this.cancel();
    const gone = (e: PointerEvent): void => this.gone(e);
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', key, true);
    window.addEventListener('blur', blur);
    window.addEventListener('pointerup', gone, true);
    window.addEventListener('pointercancel', gone, true);
    this.off.push(() => {
      window.removeEventListener('pointerup', gone, true);
      window.removeEventListener('pointercancel', gone, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', key, true);
      window.removeEventListener('blur', blur);
    });
    this.on('lostpointercapture', () => { if (this.press?.session || this.press?.kind === 'ring' || this.press?.kind === 'handle') this.cancel(); });
    const show = h.showDrag;
    if (show) {
      setDragDisplay((ghosts) => show(ghosts, false));
      this.off.push(() => setDragDisplay(null));
    }
  }

  dispose(): void {
    this.drop();
    for (const f of this.off) f();
    this.off.length = 0;
  }

  private placing(): boolean {
    return this.h.placing() || holdingCopies();
  }

  private key(e: KeyboardEvent): void {
    const p = this.press;
    if (p?.session && (e.key === 'Control' || e.key === 'Meta')) {
      this.steer(p, e.type === 'keydown');
      return;
    }
    if (p?.kind === 'ring' && p.moved && e.key === 'Shift') {
      p.free = e.type === 'keydown';
      this.h.turn?.('move', p.ring, p.lastX, p.lastY, p.free);
      return;
    }
    if (e.type === 'keydown' && (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key) && this.undoCancels(p)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (e.type !== 'keydown' || e.key !== 'Escape' || !p || !live(p)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.drop();
  }

  private undoCancels(p: Press | null): boolean {
    if (p && live(p)) {
      this.drop();
      return true;
    }
    if (!this.placing()) return false;
    this.h.place(this.lastX, this.lastY, 'cancel');
    return true;
  }

  private steer(p: Press, free: boolean): void {
    p.free = free;
    const ray = this.h.rayAt?.(p.lastX, p.lastY);
    if (p.session && ray) p.session.move(ray, free);
  }

  private drop(): void {
    const p = this.press;
    if (!p) return;
    p.session?.cancel();
    p.session = null;
    if (p.kind === 'box') this.h.boxing(null);
    if (p.kind === 'ring' && p.moved) this.h.turn?.('cancel', p.ring, p.lastX, p.lastY, p.free);
    if (p.kind === 'handle' && p.moved) this.h.handle?.('cancel', p.ring, p.lastX, p.lastY);
    if (p.kind === 'part' || p.kind === 'box' || p.kind === 'ring' || p.kind === 'handle') p.kind = 'spent';
  }

  private ray(e: MouseEvent): PointerRay | null {
    const { x, y } = this.at(e);
    return this.h.rayAt ? this.h.rayAt(x, y) : null;
  }

  private begin(p: Press): void {
    const port = dragPort();
    const show = this.h.showDrag;
    const press = this.h.rayAt ? this.h.rayAt(p.x, p.y) : null;
    if (port && show && p.grab) p.session = port.begin({ grab: p.grab, copy: p.copy, extend: p.mods.shift, press }, (ghosts) => show(ghosts, !p.copy));
    if (!p.session) p.kind = 'spent';
  }

  private on(type: string, fn: (e: Event) => void, opts?: AddEventListenerOptions): void {
    this.el.addEventListener(type, fn, opts);
    this.off.push(() => this.el.removeEventListener(type, fn, opts));
  }

  private at(e: MouseEvent): { x: number; y: number } {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /** Two fingers on the view: spread or close them to zoom about their middle, move them together to pan. A second
   *  finger ends whatever the first one started, so a pinch never also moves or picks a part. */
  private pinchPoint(): { d: number; mx: number; my: number } {
    const [a, b] = [...this.fingers.values()];
    return { d: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }

  private touchDown(e: PointerEvent): boolean {
    if (e.pointerType !== 'touch') return false;
    this.fingers.set(e.pointerId, this.at(e));
    if (this.fingers.size !== 2) return this.pinch !== null;
    this.drop();
    this.press = null;
    for (const id of [...this.fingers.keys()]) this.hold(id);
    if (this.fingers.size < 2) return true;
    this.pinch = this.pinchPoint();
    return true;
  }

  /** Keeps a finger's events coming here wherever it goes, off the view and onto the system's bars too. */
  private hold(id: number): void {
    try { this.el.setPointerCapture(id); } catch { this.fingers.delete(id); }
  }

  /** The first finger or button down means that none was: what is still held here was let go where nobody saw it. */
  private forget(e: PointerEvent): void {
    if (e.isPrimary && (this.press || this.fingers.size)) this.cancel();
  }

  private gone(e: PointerEvent): void {
    if (e.target instanceof Node && this.el.contains(e.target)) return;
    if (this.fingers.has(e.pointerId) || this.press?.id === e.pointerId) this.cancel();
  }

  private touchMove(e: PointerEvent): boolean {
    if (e.pointerType !== 'touch' || !this.fingers.has(e.pointerId)) return false;
    this.fingers.set(e.pointerId, this.at(e));
    const was = this.pinch;
    if (!was || this.fingers.size < 2) return was !== null;
    const now = this.pinchPoint();
    if (Math.abs(now.d - was.d) > 0.5) this.h.zoomAt(was.d / now.d, now.mx, now.my);
    if (now.mx !== was.mx || now.my !== was.my) this.h.pan(now.mx - was.mx, now.my - was.my);
    this.pinch = now;
    return true;
  }

  private touchUp(e: PointerEvent): boolean {
    if (e.pointerType !== 'touch' || !this.fingers.delete(e.pointerId)) return false;
    if (!this.pinch) return false;
    if (this.fingers.size === 0) this.pinch = null;
    return true;
  }

  private down(e: PointerEvent): void {
    this.forget(e);
    if (this.touchDown(e)) return;
    if (this.press) return;
    const { x, y } = this.at(e);
    const mods: Mods = { shift: e.shiftKey, toggle: e.ctrlKey || e.metaKey };
    const handle = e.button === 0 && !this.placing() && !e.altKey && !mods.toggle ? this.h.handleAt?.(x, y) ?? null : null;
    const onDial = e.button === 1 && !this.placing() && !e.altKey && !mods.toggle ? this.h.ringAt?.(x, y) ?? null : null;
    const middle = onDial !== null && shiftsPivot(onDial) ? onDial : null;
    const ring = handle !== null ? handle : middle !== null ? middle : e.button === 0 && !this.placing() && !e.altKey && !mods.toggle ? this.h.ringAt?.(x, y) ?? null : null;
    const grab = ring === null && e.button === 0 && !this.placing() && !(e.altKey && e.shiftKey) ? this.h.partAt?.(x, y) ?? null : null;
    let kind: Drag;
    const plain = e.button === 0 && !this.placing() && !e.altKey && !mods.shift && !mods.toggle;
    const painting = plain && paintPort() !== null;
    if (painting) kind = 'paint';
    else if (plain && hidePort() !== null) kind = 'box';
    else if (e.button === 2) kind = e.shiftKey ? 'pan' : 'orbit';
    else if (middle !== null) kind = 'ring';
    else if (e.button === 1) kind = 'pan';
    else if (handle !== null) kind = 'handle';
    else if (ring !== null) kind = 'ring';
    else if (e.button === 0 && !e.altKey && !mods.toggle && !this.placing() && this.h.turnsView?.()) kind = e.shiftKey ? 'pan' : 'orbit';
    else if (grab) kind = 'part';
    else if (e.button === 0 && e.altKey) kind = e.shiftKey ? 'pan' : 'orbit';
    else if (e.button === 0) kind = this.placing() ? 'click' : 'box';
    else return;
    this.press = { id: e.pointerId, button: e.button, x, y, lastX: x, lastY: y, kind, moved: false, mods, grab, copy: e.altKey, free: kind === 'ring' ? e.shiftKey : mods.toggle, session: null, ring: ring ?? -1, painted: new Set(kind === 'paint' && grab ? [grab] : []) };
    this.el.setPointerCapture(e.pointerId);
    if (e.button === 1) e.preventDefault();
  }

  private move(e: PointerEvent): void {
    if (this.touchMove(e)) return;
    const { x, y } = this.at(e);
    this.lastX = x;
    this.lastY = y;
    const p = this.press;
    if (!p || p.id !== e.pointerId) {
      if (this.placing()) this.h.place(x, y, 'move');
      else this.h.hover(x, y);
      return;
    }
    if (!p.moved && Math.hypot(x - p.x, y - p.y) < (p.kind === 'part' ? PULL : SLOP)) return;
    const first = !p.moved;
    p.moved = true;
    const dx = x - p.lastX;
    const dy = y - p.lastY;
    p.lastX = x;
    p.lastY = y;
    if (p.kind === 'orbit') this.h.orbit(dx, dy);
    else if (p.kind === 'pan') this.h.pan(dx, dy);
    else if (p.kind === 'box') this.h.boxing(this.rect(p, x, y));
    else if (p.kind === 'click' && this.placing()) this.h.place(x, y, 'move');
    else if (p.kind === 'ring') {
      if (first) this.h.turn?.('begin', p.ring, p.x, p.y, p.free);
      p.free = e.shiftKey;
      this.h.turn?.('move', p.ring, x, y, p.free);
    } else if (p.kind === 'paint') {
      const id = this.h.partAt?.(x, y) ?? null;
      if (id) p.painted.add(id);
    } else if (p.kind === 'handle') {
      if (first && !this.h.handle?.('begin', p.ring, p.x, p.y)) { p.kind = 'spent'; return; }
      this.h.handle?.('move', p.ring, x, y);
    } else if (p.kind === 'part') {
      if (first) this.begin(p);
      p.free = e.ctrlKey || e.metaKey;
      const ray = this.ray(e);
      if (p.session && ray) p.session.move(ray, p.free);
    }
  }

  private up(e: PointerEvent): void {
    if (this.touchUp(e)) return;
    const p = this.press;
    if (!p || p.id !== e.pointerId) return;
    this.press = null;
    if (this.el.hasPointerCapture(e.pointerId)) this.el.releasePointerCapture(e.pointerId);
    const { x, y } = this.at(e);
    if (p.kind === 'box' && p.moved) {
      this.h.boxing(null);
      this.h.box(this.rect(p, x, y), x >= p.x, { shift: p.mods.shift || p.mods.toggle, toggle: p.mods.toggle });
      return;
    }
    if (p.kind === 'part' && p.moved) {
      const ray = this.ray(e);
      if (p.session && ray) p.session.drop(ray, e.ctrlKey || e.metaKey);
      else p.session?.cancel();
      return;
    }
    if (p.kind === 'handle' && !p.moved && this.h.handle?.('tap', p.ring, x, y)) return;
    if ((p.kind === 'ring' || p.kind === 'handle') && !p.moved && this.h.byFinger?.() && this.h.partAt?.(x, y)) {
      if (!this.h.turn?.('point', -1, x, y, false)) this.h.click(x, y, p.mods);
      return;
    }
    if (p.kind === 'ring') {
      if (p.moved) this.h.turn?.('drop', p.ring, x, y, e.shiftKey);
      return;
    }
    if (p.kind === 'handle') {
      if (p.moved) this.h.handle?.('drop', p.ring, x, y);
      return;
    }
    if (p.kind === 'paint' && p.moved) {
      if (p.painted.size) paintPort()?.done([...p.painted]);
      return;
    }
    if (p.moved && p.kind !== 'click') return;
    if (p.button === 0 && !p.copy) {
      if (this.placing()) this.h.place(x, y, 'commit');
      else if (p.mods.shift || p.mods.toggle || !this.h.turn?.('point', -1, x, y, false)) this.h.click(x, y, p.mods);
    } else if (p.button === 1) {
      if (!this.h.turn?.('point', -1, x, y, false)) this.h.focusAt(x, y);
    } else if (p.button === 2 && this.placing()) {
      this.h.place(x, y, 'cancel');
    } else if (p.button === 2) {
      this.h.menu?.(x, y, e.clientX, e.clientY);
    }
  }

  private cancel(): void {
    this.drop();
    this.press = null;
    this.fingers.clear();
    this.pinch = null;
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const { x, y } = this.at(e);
    const { wheelZooms, pageSize } = touchFeel();
    const { dx, dy, pad } = this.roll.read(e, pageSize);
    if (e.shiftKey && !e.ctrlKey && (pad || dx !== 0)) this.h.pan(-dx, -dy);
    else if (pad && !wheelZooms) this.h.orbit(-dx, -dy);
    else {
      this.h.zoomAt(Math.exp(dy * (e.ctrlKey ? WHEEL * 6 : WHEEL)), x, y);
    }
    const p = this.press;
    if (p?.session) this.steer(p, p.free);
    if (p?.kind === 'ring' && p.moved) this.h.turn?.('move', p.ring, p.lastX, p.lastY, p.free);
  }

  private rect(p: Press, x: number, y: number): ScreenRect {
    return { x0: Math.min(p.x, x), y0: Math.min(p.y, y), x1: Math.max(p.x, x), y1: Math.max(p.y, y) };
  }
}
