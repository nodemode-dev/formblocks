import { ask, bridge, onAndroid } from './android';
import { commands } from './commands';
import { S } from './strings';
import { TL } from './tool-strings';

/** Android's own bars, kept by the app around the window. */
export const BARS = ['status', 'navigation'] as const;
export type Bar = (typeof BARS)[number];

const T = TL.full;
const watchers = new Set<() => void>();
const read = (text: string): Set<Bar> => new Set(BARS.filter((b) => text.split(' ').includes(b)));

let away = read(onAndroid() ? bridge()?.bars?.() ?? '' : '');

export const barHidden = (bar: Bar): boolean => away.has(bar);
export function onBars(fn: () => void): void { watchers.add(fn); }

async function hide(next: Set<Bar>): Promise<void> {
  const app = bridge();
  if (!onAndroid() || !app?.setBars) return;
  away = read(await ask((token) => app.setBars?.(token, [...next].join(' '))));
  for (const fn of watchers) fn();
}

export function setBar(bar: Bar, hidden: boolean): void {
  const next = new Set(away);
  if (hidden) next.add(bar);
  else next.delete(bar);
  void hide(next);
}

const whole = (): boolean => away.size === BARS.length;

if (onAndroid()) {
  commands.add({
    id: 'view.fullScreen',
    title: T.cmd.title,
    summary: T.cmd.summary,
    icon: 'fullScreen',
    group: S.group.view,
    checked: whole,
    run: () => { void hide(new Set(whole() ? [] : BARS)); },
  });
}
