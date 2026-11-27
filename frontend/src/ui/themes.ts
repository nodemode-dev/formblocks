import { commands } from './commands';
import { store } from './dom';
import { S } from './strings';

export type Theme = 'dark' | 'light';

const KEY = 'formblocks.theme';
const listeners = new Set<(theme: Theme) => void>();

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function onTheme(fn: (theme: Theme) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function setTheme(theme: Theme): void {
  store(KEY, theme);
  const root = document.documentElement;
  if (root.dataset.theme === theme) return;
  root.dataset.theme = theme;
  for (const fn of listeners) fn(theme);
}

commands.add({
  id: 'theme.toggle',
  title: S.common.theme.title,
  summary: S.common.theme.summary,
  icon: 'sun',
  group: S.group.window,
  run: () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark'),
});
