import { q, setAttr, setHidden, store, stored } from './dom';
import { onShellMounted } from './shell';
import { S } from './strings';

export type TabName = 'model' | 'steps';

const KEY = 'formblocks.rightTab';
const hosts = new Map<TabName, HTMLElement>();
const waiting = new Map<TabName, Array<(host: HTMLElement) => void>>();
const shown = new Set<(tab: TabName) => void>();
let current: TabName = stored(KEY) === 'steps' ? 'steps' : 'model';

export const currentTab = (): TabName => current;

export function onTabShown(fn: (tab: TabName) => void): void { shown.add(fn); }

export function tabHost(name: TabName, fn: (host: HTMLElement) => void): void {
  const h = hosts.get(name);
  if (h) { fn(h); return; }
  const list = waiting.get(name) ?? [];
  list.push(fn);
  waiting.set(name, list);
}

let show: (name: TabName) => void = () => undefined;

export function showTab(name: TabName): void { show(name); }

onShellMounted(({ hosts: shell }) => {
  const box = shell.tabs;
  box.innerHTML = `<div class="ui-tabbar" role="tablist" aria-label="${S.region.tabs}"><button class="ui-tab" type="button" role="tab" data-tab="model" id="ui-tab-model" aria-controls="ui-tabpanel-model">${S.tabs.model}</button><button class="ui-tab" type="button" role="tab" data-tab="steps" id="ui-tab-steps" aria-controls="ui-tabpanel-steps">${S.tabs.steps}</button></div><div class="ui-tabpanel" role="tabpanel" data-tab="model" id="ui-tabpanel-model" aria-labelledby="ui-tab-model"></div><div class="ui-tabpanel" role="tabpanel" data-tab="steps" id="ui-tabpanel-steps" aria-labelledby="ui-tab-steps"></div>`;
  const panes: Record<TabName, HTMLElement> = { model: q(box, '.ui-tabpanel[data-tab="model"]'), steps: q(box, '.ui-tabpanel[data-tab="steps"]') };
  const tabs: Record<TabName, HTMLElement> = { model: q(box, '.ui-tab[data-tab="model"]'), steps: q(box, '.ui-tab[data-tab="steps"]') };
  show = (name: TabName): void => {
    current = name;
    store(KEY, name);
    for (const n of ['model', 'steps'] as TabName[]) {
      setHidden(panes[n], n !== name);
      setAttr(tabs[n], 'aria-selected', String(n === name));
      setAttr(tabs[n], 'tabindex', n === name ? '0' : '-1');
    }
    for (const fn of shown) fn(name);
  };
  q(box, '.ui-tabbar').addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('.ui-tab');
    if (t?.dataset.tab === 'model' || t?.dataset.tab === 'steps') show(t.dataset.tab);
  });
  q(box, '.ui-tabbar').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next: TabName = current === 'model' ? 'steps' : 'model';
    show(next);
    tabs[next].focus();
  });
  show(current);
  for (const n of ['model', 'steps'] as TabName[]) {
    hosts.set(n, panes[n]);
    for (const fn of waiting.get(n) ?? []) fn(panes[n]);
    waiting.delete(n);
  }
});
