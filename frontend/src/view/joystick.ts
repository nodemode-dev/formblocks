import { onTouchFeel, touchFeel } from './touch-hub';

export interface StickHandles {
  orbit(dx: number, dy: number): void;
  invalidate(): void;
}

const PX_PER_MS = 0.36;
const LONGEST_MS = 100;
const DEAD = 0.1;
const CURVE = 1.6;
const KNOB_SHARE = 0.78;
const KEYS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function stickPush(x: number, y: number): [number, number] {
  const length = Math.hypot(x, y);
  if (length <= DEAD) return [0, 0];
  const push = Math.pow((Math.min(length, 1) - DEAD) / (1 - DEAD), CURVE);
  return [(x / length) * push, (y / length) * push];
}

export function stickTurn(push: readonly [number, number], ms: number, speed: number): [number, number] {
  const px = PX_PER_MS * Math.min(Math.max(ms, 0), LONGEST_MS) * speed;
  return [push[0] * px, push[1] * px];
}

export function attachJoystick(host: HTMLElement, h: StickHandles): { dispose(): void } {
  const pad = document.createElement('div');
  pad.className = 'fb-stick';
  pad.setAttribute('role', 'application');
  pad.tabIndex = 0;
  const knob = document.createElement('div');
  knob.className = 'fb-stick-knob';
  pad.append(knob);
  host.append(pad);
  let held: number | null = null;
  let ox = 0;
  let oy = 0;
  let radius = 1;
  let push: [number, number] = [0, 0];
  let frame = 0;
  let last = 0;
  const pressed = new Set<string>();
  const tick = (now: number): void => {
    frame = 0;
    if (push[0] === 0 && push[1] === 0) { last = 0; return; }
    if (last) {
      h.orbit(...stickTurn(push, now - last, touchFeel().stickSpeed));
      h.invalidate();
    }
    last = now;
    frame = requestAnimationFrame(tick);
  };
  const lean = (px: number, py: number): void => {
    const over = Math.max(1, Math.hypot(px, py));
    const x = px / over;
    const y = py / over;
    knob.style.transform = x || y ? `translate(${x * radius}px, ${y * radius}px)` : '';
    push = stickPush(x, y);
    if (!frame && (push[0] || push[1])) { last = 0; frame = requestAnimationFrame(tick); }
  };
  const aim = (e: PointerEvent): void => lean((e.clientX - ox) / radius, (e.clientY - oy) / radius);
  const measure = (): void => {
    const r = pad.getBoundingClientRect();
    ox = r.left + r.width / 2;
    oy = r.top + r.height / 2;
    radius = Math.max(1, (r.width / 2) * KNOB_SHARE);
  };
  const rest = (): void => {
    held = null;
    pressed.clear();
    push = [0, 0];
    knob.style.transform = '';
    pad.classList.remove('is-held');
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  };
  const down = (e: PointerEvent): void => {
    if (held !== null || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    held = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    measure();
    pad.classList.add('is-held');
    aim(e);
  };
  const move = (e: PointerEvent): void => { if (e.pointerId === held) aim(e); };
  const up = (e: PointerEvent): void => { if (e.pointerId === held) rest(); };
  const key = (e: KeyboardEvent): void => {
    if (!KEYS[e.key] || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || held !== null) return;
    e.preventDefault();
    e.stopPropagation();
    if (!pressed.size) measure();
    if (e.type === 'keydown') pressed.add(e.key);
    else pressed.delete(e.key);
    const lit = [...pressed].map((k) => KEYS[k] ?? [0, 0]);
    lean(lit.reduce((n, k) => n + k[0], 0), lit.reduce((n, k) => n + k[1], 0));
  };
  const paint = (): void => {
    const feel = touchFeel();
    if (pad.hidden === feel.stickShown) {
      pad.hidden = !feel.stickShown;
      if (pad.hidden) rest();
    }
    if (pad.title === feel.stickLabel) return;
    pad.title = feel.stickLabel;
    pad.setAttribute('aria-label', feel.stickLabel);
  };
  const off = onTouchFeel(paint);
  paint();
  pad.addEventListener('pointerdown', down);
  pad.addEventListener('pointermove', move);
  pad.addEventListener('pointerup', up);
  pad.addEventListener('pointercancel', up);
  pad.addEventListener('lostpointercapture', up);
  pad.addEventListener('keydown', key);
  pad.addEventListener('keyup', key);
  pad.addEventListener('blur', () => { if (held === null) rest(); });
  return {
    dispose(): void {
      rest();
      off();
      pad.remove();
    },
  };
}
