import { commands, type WindowCommand } from './commands';
import { store, stored } from './dom';
import { fitView, setView, viewport } from './model-view';
import type { ViewName } from './mounts';
import { S } from './strings';

const T = S.view;
const KEY = 'formblocks.clearView';
const has = (): boolean => viewport() !== null;

const views: Array<[ViewName, string, { title: string; summary: string }]> = [
  ['front', 'Alt+1', T.front],
  ['back', 'Alt+2', T.back],
  ['left', 'Alt+3', T.left],
  ['right', 'Alt+4', T.right],
  ['top', 'Alt+5', T.top],
  ['bottom', 'Alt+6', T.bottom],
  ['iso', 'Alt+0', T.corner],
];

function clearState(): 'on' | 'off' | null {
  const v = document.documentElement.dataset.clear;
  return v === 'on' || v === 'off' ? v : null;
}

function narrow(): boolean { return window.matchMedia('(max-width: 1023px)').matches; }

function toggleClear(): void {
  const shownNow = clearState() === 'off' || (clearState() === null && !narrow());
  const next = shownNow ? 'on' : 'off';
  document.documentElement.dataset.clear = next;
  store(KEY, next);
}

const kept = stored(KEY);
if (kept === 'on' || kept === 'off') document.documentElement.dataset.clear = kept;

const cmd = (id: string, words: { title: string; summary: string }, ic: string, keys: string, run: () => void, enabled?: () => boolean): WindowCommand =>
  ({ id, title: words.title, summary: words.summary, icon: ic, group: S.group.view, keys, run, ...(enabled ? { enabled } : {}) });

commands.add(
  cmd('view.fit', T.fit, 'fit', 'F', fitView, has),
  ...views.map(([name, keys, words]) => cmd(`view.${name}`, words, 'brick', keys, () => setView(name), has)),
  cmd('view.clear', T.clear, 'grid', 'Mod+\\', toggleClear),
);
