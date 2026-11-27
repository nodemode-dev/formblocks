import { q, setAttr, setHidden, stored } from './dom';
import { icon } from './icons';
import { onShellMounted } from './shell';
import { columnLayout, isFolded, keepTab, onColumn, openSection } from './splits';
import { S, fill } from './strings';

export type TabName = 'model' | 'steps' | 'parts' | 'info';

const NAMES: TabName[] = ['model', 'steps', 'parts', 'info'];
const isTab = (v: string | null | undefined): v is TabName => NAMES.includes(v as TabName);
const hosts = new Map<TabName, HTMLElement>();
const waiting = new Map<TabName, Array<(host: HTMLElement) => void>>();
const shown = new Set<(tab: TabName) => void>();
const kept = columnLayout().tab ?? stored('formblocks.rightTab');
let current: TabName = isTab(kept) ? kept : 'model';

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

export function showTab(name: TabName): void {
  openSection('tabs');
  show(name);
}

onShellMounted(({ hosts: shell }) => {
  const box = shell.tabs;
  const bar = NAMES.map((n) => `<button class="ui-tab" type="button" role="tab" data-tab="${n}" id="ui-tab-${n}" aria-controls="ui-tabpanel-${n}">${S.tabs[n]}</button>`).join('');
  const panels = NAMES.map((n) => `<div class="ui-tabpanel" role="tabpanel" data-tab="${n}" id="ui-tabpanel-${n}" aria-labelledby="ui-tab-${n}"></div>`).join('');
  const fold = [
    `<button class="ui-icon-btn ui-tabfold" type="button" data-fold="tabs" aria-expanded="true" aria-controls="ui-sec-tabs" title="${fill(S.column.fold, { name: S.column.tabs })}">`,
    `<span class="ui-sec-chev">${icon('chevronDown')}</span>`,
    '</button>',
  ].join('');
  box.innerHTML = `<div class="ui-tabhead"><div class="ui-tabbar" role="tablist" aria-label="${S.region.tabs}">${bar}</div>${fold}</div>${panels}`;
  const panes = Object.fromEntries(NAMES.map((n) => [n, q(box, `.ui-tabpanel[data-tab="${n}"]`)])) as Record<TabName, HTMLElement>;
  const tabs = Object.fromEntries(NAMES.map((n) => [n, q(box, `.ui-tab[data-tab="${n}"]`)])) as Record<TabName, HTMLElement>;
  show = (name: TabName): void => {
    current = name;
    keepTab(name);
    for (const n of NAMES) {
      setHidden(panes[n], n !== name);
      setAttr(tabs[n], 'aria-selected', String(n === name));
      setAttr(tabs[n], 'tabindex', n === name ? '0' : '-1');
    }
    for (const fn of shown) fn(name);
  };
  q(box, '.ui-tabbar').addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('.ui-tab')?.dataset.tab;
    if (isTab(t)) showTab(t);
  });
  q(box, '.ui-tabbar').addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const edge = { Home: NAMES[0], End: NAMES[NAMES.length - 1] }[e.key];
    if (step === undefined && edge === undefined) return;
    e.preventDefault();
    const next: TabName = edge ?? (NAMES[(NAMES.indexOf(current) + (step ?? 0) + NAMES.length) % NAMES.length] as TabName);
    showTab(next);
    tabs[next].focus();
  });
  onColumn((l) => { if (isTab(l.tab) && l.tab !== current) show(l.tab); });
  show(current);
  if (isFolded('tabs')) for (const n of NAMES) panes[n].inert = true;
  for (const n of NAMES) {
    hosts.set(n, panes[n]);
    for (const fn of waiting.get(n) ?? []) fn(panes[n]);
    waiting.delete(n);
  }
});
