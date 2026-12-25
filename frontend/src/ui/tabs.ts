import { onPanelShown, panelOn, showPanel } from './dock-panels';
import { onShellMounted } from './shell';

export type TabName = 'model' | 'steps' | 'parts' | 'info';

const NAMES: TabName[] = ['model', 'steps', 'parts', 'info'];
const hosts = new Map<TabName, HTMLElement>();
const waiting = new Map<TabName, Array<(host: HTMLElement) => void>>();
const panelOf = (name: TabName): string => (name === 'parts' ? 'partslist' : name);

export const tabOn = (name: TabName): boolean => panelOn(panelOf(name));

export function onTabShown(name: TabName, fn: () => void): void { onPanelShown((id) => { if (id === panelOf(name)) fn(); }); }

export function tabHost(name: TabName, fn: (host: HTMLElement) => void): void {
  const h = hosts.get(name);
  if (h) { fn(h); return; }
  const list = waiting.get(name) ?? [];
  list.push(fn);
  waiting.set(name, list);
}

export function showTab(name: TabName): void { showPanel(panelOf(name)); }

onShellMounted(({ hosts: shell }) => {
  for (const n of NAMES) {
    hosts.set(n, shell.tabPanes[n]);
    for (const fn of waiting.get(n) ?? []) fn(shell.tabPanes[n]);
    waiting.delete(n);
  }
});
