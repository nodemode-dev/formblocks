export interface StickHandles {
  orbit(dx: number, dy: number): void;
  invalidate(): void;
}

const RADIUS = 44;
const SPEED = 6;

export const wantsStick = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function attachJoystick(host: HTMLElement, h: StickHandles, label: string): { dispose(): void } {
  const pad = document.createElement('div');
  pad.className = 'fb-stick';
  pad.setAttribute('role', 'slider');
  pad.setAttribute('aria-label', label);
  pad.title = label;
  const knob = document.createElement('div');
  knob.className = 'fb-stick-knob';
  pad.append(knob);
  host.append(pad);
  let held: number | null = null;
  let ox = 0;
  let oy = 0;
  let vx = 0;
  let vy = 0;
  let frame = 0;
  const tick = (): void => {
    frame = 0;
    if (held === null || (vx === 0 && vy === 0)) return;
    h.orbit(vx * SPEED, vy * SPEED);
    h.invalidate();
    frame = requestAnimationFrame(tick);
  };
  const aim = (e: PointerEvent): void => {
    let dx = e.clientX - ox;
    let dy = e.clientY - oy;
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) { dx = (dx / len) * RADIUS; dy = (dy / len) * RADIUS; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    vx = dx / RADIUS;
    vy = dy / RADIUS;
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const down = (e: PointerEvent): void => {
    if (held !== null) return;
    e.preventDefault();
    e.stopPropagation();
    held = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    const r = pad.getBoundingClientRect();
    ox = r.left + r.width / 2;
    oy = r.top + r.height / 2;
    pad.classList.add('is-held');
    aim(e);
  };
  const move = (e: PointerEvent): void => { if (e.pointerId === held) aim(e); };
  const up = (e: PointerEvent): void => {
    if (e.pointerId !== held) return;
    held = null;
    vx = vy = 0;
    knob.style.transform = '';
    pad.classList.remove('is-held');
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };
  pad.addEventListener('pointerdown', down);
  pad.addEventListener('pointermove', move);
  pad.addEventListener('pointerup', up);
  pad.addEventListener('pointercancel', up);
  return {
    dispose(): void {
      if (frame) cancelAnimationFrame(frame);
      pad.remove();
    },
  };
}
