import { commands } from '../commands';
import { onPanelMenu, registerPanel, renamePanel, showPanel, unregisterPanel } from '../dock-panels';
import { notice, noticeAction } from '../notice';
import { rule, type RowAction } from '../row-menu';
import { S, fill } from '../strings';
import { buttonFor } from './entries';
import { PanelView } from './panel-view';
import { BUTTONS_MOST, copyOf, freshId, mine, NAME_MOST, onMine, PANELS_MOST, setMine, type Button, type MyPanel } from './store';
import { MP } from './strings';

const T = MP.panel;
const PREFIX = 'my.';
const ORDER = 1000;
const views = new Map<string, PanelView>();
const known = new Map<string, MyPanel>();

export const dockId = (id: string): string => `${PREFIX}${id}`;
export const panelOf = (id: string): MyPanel | undefined => mine('my_panels').find((p) => p.id === id);
const idOf = (dock: string): string => (dock.startsWith(PREFIX) ? dock.slice(PREFIX.length) : '');

function sync(): void {
  const all = mine('my_panels');
  const now = new Set(all.map((p) => p.id));
  for (const id of known.keys()) {
    if (now.has(id)) continue;
    known.delete(id);
    views.delete(id);
    unregisterPanel(dockId(id));
  }
  all.forEach((p, i) => {
    const had = known.get(p.id);
    known.set(p.id, p);
    if (had) renamePanel(dockId(p.id), p.name, p.icon);
    else registerPanel({
      id: dockId(p.id), title: p.name, icon: p.icon, named: true, away: true,
      home: { workspace: 'all', side: 'left', order: ORDER + i },
      least: 96, first: 260,
      mount: (host) => {
        const view = new PanelView(host, p.id, { get: () => panelOf(p.id), set: (change) => changePanel(p.id, change), remove: () => removePanel(p.id) });
        views.set(p.id, view);
      },
    });
    views.get(p.id)?.paint();
  });
}

export function changePanel(id: string, change: Partial<MyPanel>): void {
  setMine({ my_panels: mine('my_panels').map((p) => (p.id === id ? { ...p, ...change } : p)) });
}

export function editPanel(id: string, on = true): void {
  showPanel(dockId(id));
  requestAnimationFrame(() => views.get(id)?.edit(on));
}

function freeName(): string {
  const taken = new Set(mine('my_panels').map((p) => p.name));
  for (let n = 1; ; n += 1) {
    const name = n === 1 ? T.named : `${T.named} ${n}`;
    if (!taken.has(name)) return name;
  }
}

export function newPanel(first: Partial<Pick<MyPanel, 'buttons' | 'parts' | 'colours'>> = {}): void {
  const all = mine('my_panels');
  if (all.length >= PANELS_MOST) { notice(T.full, 'error'); return; }
  const id = freshId();
  setMine({ my_panels: [...all, { id, name: freeName(), icon: 'customPanel', look: 'names', buttons: [], parts: [], colours: [], note: '', ...first }] });
  editPanel(id);
}

export function removePanel(id: string): void {
  const all = mine('my_panels');
  const at = all.findIndex((p) => p.id === id);
  const was = all[at];
  if (!was) return;
  const kept = copyOf(was);
  setMine({ my_panels: all.filter((p) => p.id !== id) });
  noticeAction(fill(T.gone, { name: was.name }), {
    label: T.back,
    run: () => {
      const now = mine('my_panels');
      if (now.some((p) => p.id === id)) return;
      setMine({ my_panels: [...now.slice(0, at), kept, ...now.slice(at)] });
      showPanel(dockId(id));
    },
  });
}

export function addButton(id: string, b: Button): void {
  const p = panelOf(id);
  if (!p || p.buttons.some((x) => x.run === b.run) || p.buttons.length >= BUTTONS_MOST) return;
  changePanel(id, { buttons: [...p.buttons, b] });
}

export function addRows(run: string): RowAction[] {
  const all = mine('my_panels');
  const done = (id: string): void => {
    const p = panelOf(id);
    if (!p) return;
    addButton(id, buttonFor(run));
    showPanel(dockId(id));
    notice(fill(MP.add.added, { name: p.name }), 'ok');
  };
  return [
    ...all.map((p): RowAction => ({ id: `add:${p.id}`, label: fill(MP.add.to, { name: p.name }), icon: p.icon, enabled: !p.buttons.some((b) => b.run === run) && p.buttons.length < BUTTONS_MOST, run: () => done(p.id) })),
    { id: 'add.new', label: MP.add.toNew, icon: 'customPanel', enabled: all.length < PANELS_MOST, run: () => newPanel({ buttons: [buttonFor(run)] }) },
  ];
}

export function movePanelTo(id: string, to: number): void {
  const all = [...mine('my_panels')];
  const at = all.findIndex((p) => p.id === id);
  if (at < 0) return;
  all.splice(to, 0, ...all.splice(at, 1));
  setMine({ my_panels: all });
}

export const cleanName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, NAME_MOST);

commands.add({ id: 'panel.new', title: T.cmd.title, summary: T.cmd.summary, icon: 'customPanel', group: S.group.window, run: () => newPanel() });

onPanelMenu((dock) => {
  const id = idOf(dock);
  const page = commands.get('workspace.customise');
  return [
    rule('mine'),
    ...(id ? [{ id: 'mine.edit', label: T.edit, icon: 'rename', run: () => editPanel(id) }] : []),
    ...(page ? [{ id: 'mine.page', label: page.title, icon: page.icon, hint: page.summary, run: () => page.run() }] : []),
  ];
});

sync();
onMine((changed) => { if (changed.has('my_panels')) sync(); });
