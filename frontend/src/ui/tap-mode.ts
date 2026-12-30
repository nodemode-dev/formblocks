import { settings } from '../io/settings';
import { coarse, onCoarse } from '../view/touch-hub';

export type TapMode = 'set' | 'add' | 'remove';

let mode: TapMode = 'set';
let shown: () => boolean = () => false;
const watchers = new Set<() => void>();

/** What a tap on a part does: chooses it alone, adds it to the selection or takes it out. It counts only while its buttons are on the screen. */
export const tapMode = (): TapMode => (mode !== 'set' && shown() ? mode : 'set');

export function setTapMode(next: TapMode): void {
  mode = next === mode ? 'set' : next;
  for (const fn of watchers) fn();
}

export function onTapMode(fn: () => void): void { watchers.add(fn); }
export function tapButtonsShown(fn: () => boolean): void { shown = fn; }

/** Whether buttons made for a finger are wanted, by the same setting as the keys over the view. */
export function fingerButtons(): boolean {
  const keys = settings.value['touch_keys'] ?? 'auto';
  return settings.ready && (keys === 'on' || (keys === 'auto' && coarse()));
}

export function onFingerButtons(fn: () => void): void {
  settings.onChange(fn);
  onCoarse(fn);
}
