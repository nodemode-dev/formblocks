export interface TouchFeel {
  handleScale: number;
  stickSpeed: number;
  stickShown: boolean;
  stickLabel: string;
}

const MOUSE_REACH = 9;
const FINGER_REACH = 22;

let feel: TouchFeel = { handleScale: 1, stickSpeed: 1, stickShown: false, stickLabel: '' };
let finger = false;
const watchers = new Set<() => void>();

const coarseQuery = typeof matchMedia === 'function' ? matchMedia('(pointer: coarse)') : null;

export const coarse = (): boolean => coarseQuery?.matches === true;

export function onCoarse(fn: () => void): void {
  coarseQuery?.addEventListener('change', fn);
}

export const touchFeel = (): Readonly<TouchFeel> => feel;

export function setTouchFeel(change: Partial<TouchFeel>): void {
  const next = { ...feel, ...change };
  if (JSON.stringify(next) === JSON.stringify(feel)) return;
  feel = next;
  for (const fn of watchers) fn();
}

export function onTouchFeel(fn: () => void): () => void {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}

export function watchFinger(el: HTMLElement): () => void {
  const seen = (e: PointerEvent): void => { finger = e.pointerType === 'touch'; };
  el.addEventListener('pointerdown', seen, true);
  el.addEventListener('pointermove', seen, true);
  return () => {
    el.removeEventListener('pointerdown', seen, true);
    el.removeEventListener('pointermove', seen, true);
  };
}

export const byFinger = (): boolean => finger;

export const nearReach = (): number => MOUSE_REACH * Math.max(1, feel.handleScale);

export const reach = (): number => (finger ? Math.max(FINGER_REACH, nearReach()) : nearReach());
