export const DOWN = ['t', 'm', 'b'] as const;
export const ACROSS = ['l', 'c', 'r'] as const;
export type At = `${typeof DOWN[number]}${typeof ACROSS[number]}`;
export interface Spot { at: At; x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }

export const EDGE = 10;
export const APART = 6;

const inside = (v: number, size: number, room: number): number => Math.max(0, Math.min(v, room - size));
const along = (side: string, by: number, size: number, room: number): number => (side === 'l' || side === 't' ? by : side === 'r' || side === 'b' ? room - size - by : (room - size) / 2 + by);

export function boxAt(s: Spot, w: number, h: number, room: { w: number; h: number }): Box {
  return { x: inside(along(s.at[1] ?? 'l', s.x, w, room.w), w, room.w), y: inside(along(s.at[0] ?? 't', s.y, h, room.h), h, room.h), w, h };
}

export function spotOf(b: Box, room: { w: number; h: number }): Spot {
  const third = (at: number, size: number, full: number): 0 | 1 | 2 => {
    const middle = (at + size / 2) / Math.max(1, full);
    return middle < 1 / 3 ? 0 : middle > 2 / 3 ? 2 : 1;
  };
  const col = third(b.x, b.w, room.w);
  const row = third(b.y, b.h, room.h);
  const by = (n: 0 | 1 | 2, at: number, size: number, full: number): number => Math.round(n === 0 ? at : n === 2 ? full - size - at : at - (full - size) / 2);
  return { at: `${DOWN[row]}${ACROSS[col]}`, x: by(col, b.x, b.w, room.w), y: by(row, b.y, b.h, room.h) };
}

export const meets = (a: Box, b: Box, gap = APART): boolean => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

export function nearestFree(want: Box, taken: readonly Box[], room: { w: number; h: number }): Box {
  const free = (b: Box): boolean => !taken.some((t) => meets(b, t, APART - 0.5));
  if (free(want)) return want;
  const far = (b: Box): number => Math.hypot(b.x - want.x, b.y - want.y);
  const xs = [want.x, EDGE, room.w - want.w - EDGE, ...taken.flatMap((t) => [t.x - want.w - APART, t.x + t.w + APART])];
  const ys = [want.y, EDGE, room.h - want.h - EDGE, ...taken.flatMap((t) => [t.y - want.h - APART, t.y + t.h + APART])];
  let best: Box | null = null;
  for (const x of xs) for (const y of ys) {
    if (x < 0 || y < 0 || x + want.w > room.w || y + want.h > room.h) continue;
    const b = { ...want, x, y };
    if ((!best || far(b) < far(best)) && free(b)) best = b;
  }
  return best ?? want;
}

let cube: Spot | null = null;
const watchers = new Set<() => void>();

export const cubeSpot = (): Spot | null => cube;

export function setCubeSpot(next: Spot | null): void {
  if (JSON.stringify(next) === JSON.stringify(cube)) return;
  cube = next;
  for (const fn of watchers) fn();
}

export function onCubeSpot(fn: () => void): () => void {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}
