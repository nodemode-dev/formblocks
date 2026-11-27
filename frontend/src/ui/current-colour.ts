import { settings } from '../io/settings';
import { store, stored } from './dom';
import { runCommand } from './run';

const KEY = 'formblocks.colour';
const FIRST = 4;

const usable = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n !== 16 && n !== 24;

function kept(): number {
  const n = Number(stored(KEY));
  return stored(KEY) !== null && usable(n) ? n : FIRST;
}

let code = kept();
const listeners = new Set<(code: number) => void>();

export const currentColour = (): number => code;

export function onCurrentColour(fn: (code: number) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function take(next: number): void {
  if (next === code) return;
  code = next;
  store(KEY, String(next));
  for (const fn of listeners) fn(next);
}

let asking = 0;

function fromEngine(): void {
  const n = settings.value.current_colour;
  if (!asking && usable(n)) take(n);
}

export function setCurrentColour(next: number): void {
  if (!usable(next)) return;
  take(next);
  asking++;
  void runCommand('colours.current', { colour: next }).finally(() => { asking--; fromEngine(); });
}

settings.onChange(fromEngine);
