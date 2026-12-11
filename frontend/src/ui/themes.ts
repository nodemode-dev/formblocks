import { commands } from './commands';
import { store, stored } from './dom';
import { S } from './strings';
import { accentHex, accentInk, CLASSIC, DEFAULT_ACCENT, DEFAULT_THEME, isAccent, isLight, isTheme } from './theme-list';

export type Theme = string;

const KEY = 'formblocks.theme';
const ACCENT_KEY = 'formblocks.accent';
const listeners = new Set<(theme: Theme) => void>();

export function currentTheme(): Theme {
  const id = document.documentElement.dataset.theme ?? '';
  return isTheme(id) ? id : DEFAULT_THEME;
}

export function currentAccent(): string {
  const kept = stored(ACCENT_KEY);
  return kept && isAccent(kept) ? kept : DEFAULT_ACCENT;
}

function paintAccent(accent: string, theme: Theme): void {
  const root = document.documentElement;
  const hex = accentHex(accent, theme);
  if (accent === CLASSIC) root.style.removeProperty('--accent-color');
  else if (root.style.getPropertyValue('--accent-color') !== hex) root.style.setProperty('--accent-color', hex);
  const ink = accentInk(hex);
  if (root.style.getPropertyValue('--accent-contrast') !== ink) root.style.setProperty('--accent-contrast', ink);
}

export function setAccent(accent: string): void {
  if (!isAccent(accent)) return;
  store(ACCENT_KEY, accent);
  paintAccent(accent, currentTheme());
  for (const fn of listeners) fn(currentTheme());
}

export function onTheme(fn: (theme: Theme) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function setTheme(theme: Theme): void {
  if (!isTheme(theme)) return;
  store(KEY, theme);
  const root = document.documentElement;
  if (root.dataset.theme === theme) return;
  paintAccent(currentAccent(), theme);
  if (isLight(theme)) root.dataset.light = 'true';
  else delete root.dataset.light;
  root.dataset.theme = theme;
  for (const fn of listeners) fn(theme);
}

commands.add({
  id: 'theme.toggle',
  title: S.common.theme.title,
  summary: S.common.theme.summary,
  icon: 'sun',
  group: S.group.window,
  run: () => setTheme(isLight(currentTheme()) ? DEFAULT_THEME : 'light'),
});
