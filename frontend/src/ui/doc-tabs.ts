import '../styles/doc-tabs.css';
import { api, onStanding } from '../io/api';
import { live } from '../io/live';
import { commands } from './commands';
import { docStore } from './doc-store';
import { el, patchList, q, setAttr, setClass, setHidden, setText, setTitle } from './dom';
import { settled, untitledFor } from './file-actions';
import { icon } from './icons';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { S, fill } from './strings';

const T = S.doctabs;

export interface OpenTab { id: string; name: string | null; path: string | null; dirty: boolean; parts: number; active: boolean }

let tabs: OpenTab[] = [];
const watchers = new Set<(list: OpenTab[]) => void>();

export const openTabs = (): OpenTab[] => tabs;
export function onTabs(fn: (list: OpenTab[]) => void): void { watchers.add(fn); }

export const tabName = (t: OpenTab): string => t.name ?? untitledFor(t.id);

function take(list: unknown): void {
  if (!Array.isArray(list)) return;
  tabs = list as OpenTab[];
  for (const fn of watchers) fn(tabs);
}

export async function refreshTabs(): Promise<void> {
  try {
    take(((await api.run('tabs.list', {})).result as { tabs: OpenTab[] }).tabs);
  } catch {
    return;
  }
}

export async function closeTab(id: string): Promise<void> {
  const t = tabs.find((x) => x.id === id);
  if (!t) return;
  if (t.dirty) {
    if (!t.active && !(await runCommand('tabs.switch', { id }))) return;
    await docStore.load(true);
    if (!(await settled())) return;
  }
  await runCommand('tabs.close', { id, discard: true });
}

export async function showTab(id: string): Promise<void> {
  const t = tabs.find((x) => x.id === id);
  if (!t || t.active) return;
  await runCommand('tabs.switch', { id });
}

commands.add(
  { id: 'tabs.new', title: T.newTab.title, summary: T.newTab.summary, icon: 'add', group: S.group.window, keys: 'Mod+T', run: () => { void runCommand('tabs.new'); } },
  { id: 'tabs.close', title: T.closeTab.title, summary: T.closeTab.summary, icon: 'close', group: S.group.window, keys: 'Mod+Shift+W', run: () => { const on = tabs.find((t) => t.active); if (on) void closeTab(on.id); } },
  { id: 'tabs.next', title: T.next.title, summary: T.next.summary, icon: 'next', group: S.group.window, keys: 'Mod+Alt+ArrowRight', enabled: () => tabs.length > 1, run: () => { void runCommand('tabs.next'); } },
  { id: 'tabs.prev', title: T.prev.title, summary: T.prev.summary, icon: 'prev', group: S.group.window, keys: 'Mod+Alt+ArrowLeft', enabled: () => tabs.length > 1, run: () => { void runCommand('tabs.prev'); } },
);

const TAB = `<div class="ui-doctab" role="tab" tabindex="-1" aria-selected="false"><span class="ui-doctab-icon">${icon('brick')}</span><span class="ui-doctab-name"></span><span class="ui-doctab-dot" aria-hidden="true"></span><button class="ui-doctab-close" type="button" tabindex="-1">${icon('close')}</button></div>`;

onShellMounted(({ hosts }) => {
  const host = hosts.doctabs;
  host.innerHTML = `<button class="ui-doctab-home" type="button" data-cmd="app.home" title="${T.home}" aria-label="${T.home}">${icon('home')}</button><div class="ui-doctab-list" role="tablist" aria-label="${T.label}"></div><button class="ui-doctab-add" type="button" data-cmd="tabs.new" title="${T.newTab.title}" aria-label="${T.newTab.title}">${icon('add')}</button>`;
  const list = q(host, '.ui-doctab-list');
  const paint = (): void => {
    patchList(list, tabs, {
      key: (t) => t.id,
      create: () => el(TAB),
      update: (node, t) => {
        const name = tabName(t);
        setText(q(node, '.ui-doctab-name'), name);
        setTitle(node, t.path ? `${name} · ${t.path}` : name);
        setAttr(node, 'aria-selected', String(t.active));
        setAttr(node, 'tabindex', t.active ? '0' : '-1');
        setClass(node, 'is-dirty', t.dirty);
        const close = q<HTMLButtonElement>(node, '.ui-doctab-close');
        const label = fill(T.closeOne, { name });
        setTitle(close, label);
        setAttr(close, 'aria-label', label);
        node.dataset.tab = t.id;
      },
    });
    setHidden(list, tabs.length === 0);
    const on = list.querySelector<HTMLElement>('.ui-doctab[aria-selected="true"]');
    if (on) {
      const box = list.getBoundingClientRect();
      const r = on.getBoundingClientRect();
      if (r.left < box.left || r.right > box.right) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };
  onTabs(paint);
  list.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const tab = t.closest<HTMLElement>('.ui-doctab');
    if (!tab?.dataset.tab) return;
    if (t.closest('.ui-doctab-close')) void closeTab(tab.dataset.tab);
    else void showTab(tab.dataset.tab);
  });
  list.addEventListener('auxclick', (e) => {
    const tab = (e.target as HTMLElement).closest<HTMLElement>('.ui-doctab');
    if (e.button === 1 && tab?.dataset.tab) { e.preventDefault(); void closeTab(tab.dataset.tab); }
  });
  list.addEventListener('keydown', (e) => {
    const all = [...list.querySelectorAll<HTMLElement>('.ui-doctab')];
    const at = all.indexOf(e.target as HTMLElement);
    if (at < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      all[(at + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length]?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const id = (e.target as HTMLElement).dataset.tab;
      if (id) void showTab(id);
    } else if (e.key === 'Delete') {
      const id = (e.target as HTMLElement).dataset.tab;
      if (id) void closeTab(id);
    }
  });
  live.on('tabs', (m) => take(m.tabs));
  let dirty = docStore.state.dirty;
  let path = docStore.state.path;
  onStanding((s) => {
    if (s.command.startsWith('tabs.') && s.command !== 'tabs.list') take((s.result as { tabs?: unknown } | null)?.tabs);
  });
  docStore.onChange(() => {
    const s = docStore.state;
    const shown = !s.tab || tabs.some((t) => t.active && t.id === s.tab);
    if (shown && s.dirty === dirty && s.path === path) return;
    dirty = s.dirty;
    path = s.path;
    void refreshTabs();
  });
  live.onState((s) => { if (s === 'open') void refreshTabs(); });
  void refreshTabs();
});
