import { settings } from '../../io/settings';
import { displayNow, setDisplay } from '../display';
import { setAttr, store, stored } from '../dom';
import { onShellMounted, type ShellHosts } from '../shell';
import { stickShown } from '../touch-look';
import { onWorkspace, workspace, type WorkspaceId } from '../workspaces';
import { mine, onMine, setMine, SHOWS, type Show } from './store';

const FIRST: Partial<Record<WorkspaceId, Show[]>> = { animate: ['rail'], manual: ['rail'] };
const OLD_RAIL = 'formblocks.toolRail';

const watchers = new Set<() => void>();
let shell: ShellHosts | null = null;

export const firstOff = (ws: WorkspaceId): Show[] => FIRST[ws] ?? [];
export const offIn = (ws: WorkspaceId = workspace()): Show[] => mine('view_shows')[ws] ?? firstOff(ws);
export function onShows(fn: () => void): void { watchers.add(fn); }

const keysOn = (): boolean => shell?.viewport.dataset.touchKeys === 'on';

export function showsNow(what: Show): boolean {
  if (offIn().includes(what)) return false;
  if (what === 'cube') return displayNow().cube;
  if (what === 'stick') return stickShown();
  return what === 'touch' ? keysOn() : true;
}

export function showable(what: Show): boolean {
  if (what === 'strip') return !shell?.root.dataset.wsFilled?.includes('bottom');
  if (what === 'layouts') return shell?.root.dataset.room !== 'small';
  if (what === 'bar' || what === 'touch') return workspace() === 'build';
  if (what === 'angle') return workspace() === 'build' || workspace() === 'scene';
  return workspace() !== 'manual' || what === 'rail' || what === 'status';
}

export function setOff(off: Show[], ws: WorkspaceId = workspace()): void {
  const all = { ...mine('view_shows') };
  const next = SHOWS.filter((s) => off.includes(s));
  if (JSON.stringify(next) === JSON.stringify(firstOff(ws))) delete all[ws];
  else all[ws] = next;
  setMine({ view_shows: all });
}

export function setShows(what: Show, on: boolean): void {
  setOff(on ? offIn().filter((s) => s !== what) : [...offIn(), what]);
  if (!on) return;
  if (what === 'cube' && !displayNow().cube) setDisplay({ cube: true });
  if (what === 'touch' && !keysOn()) void settings.set({ touch_keys: 'on' });
  if (what === 'stick' && !stickShown()) void settings.set({ stick_mouse: true });
}

function apply(): void {
  const off = offIn();
  setAttr(document.documentElement, 'data-tool-rail', off.includes('rail') ? 'off' : 'on');
  if (shell) setAttr(shell.root, 'data-off', off.join(' '));
  for (const fn of watchers) fn();
}

if (stored(OLD_RAIL) === 'off') {
  store(OLD_RAIL, 'on');
  const all = mine('view_shows');
  const without = (ws: WorkspaceId): Show[] => SHOWS.filter((s) => s === 'rail' || offIn(ws).includes(s));
  setMine({ view_shows: { ...all, build: without('build'), scene: without('scene') } });
}

onMine((changed) => { if (changed.has('view_shows')) apply(); });
onShellMounted(({ hosts }) => {
  shell = hosts;
  onWorkspace(apply);
  apply();
  settings.onChange(() => { for (const fn of watchers) fn(); });
});
