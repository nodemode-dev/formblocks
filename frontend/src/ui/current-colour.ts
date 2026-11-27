import { store, stored } from './dom';

const KEY = 'formblocks.colour';
const FIRST = 4;

function kept(): number {
  const n = Number(stored(KEY));
  return Number.isInteger(n) && n >= 0 && n !== 16 && n !== 24 && stored(KEY) !== null ? n : FIRST;
}

let code = kept();
const listeners = new Set<(code: number) => void>();

export const currentColour = (): number => code;

export function onCurrentColour(fn: (code: number) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function setCurrentColour(next: number): void {
  if (next === code) return;
  code = next;
  store(KEY, String(next));
  for (const fn of listeners) fn(next);
}
