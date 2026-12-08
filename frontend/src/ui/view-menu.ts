import './view-menu.css';
import { api } from '../io/api';
import { catalogue } from '../io/catalogue';
import { settings } from '../io/settings';
import { viewExtras } from '../view/extras';
import { cameraReported } from './camera-sync';
import { commands } from './commands';
import { docStore } from './doc-store';
import { el, setAttr } from './dom';
import { icon } from './icons';
import { notice } from './notice';
import { closeRowMenu, openRowMenu, type RowAction } from './row-menu';
import { invoke, runCommand } from './run';
import { onShellMounted } from './shell';
import { fadeOn } from './step-strip';
import { viewport } from './model-view';
import { LAYOUT_COMMANDS } from './view-keys';
import { S, fill } from './strings';

const T = S.viewMenu;
const PRESETS = ['view.iso', 'view.front', 'view.back', 'view.left', 'view.right', 'view.top', 'view.bottom'];
const GAP = 4;

interface Saved { place: number; name: string }

let saved: Saved[] = [];
let asked = 0;

async function refreshSaved(): Promise<void> {
  const mine = ++asked;
  try {
    const answer = await api.run('views.list');
    const views = (answer.result as { views?: Saved[] } | null)?.views;
    if (mine === asked && Array.isArray(views)) saved = views.filter((v) => typeof v.name === 'string');
  } catch {
    return;
  }
}

const mark = (on: boolean): string => (on ? 'check' : 'blank');

function windowItem(id: string, ic: string, label?: string, on?: boolean): RowAction {
  const c = commands.get(id);
  return { id, label: label ?? c?.title ?? id, icon: on === undefined ? ic : mark(on), keys: c?.keys, hint: c?.summary, enabled: !!c && commands.enabled(c), run: () => { commands.run(id); } };
}

function form(name: string, label: string, ic: string): RowAction {
  return {
    id: `form:${name}`, label, icon: ic, enabled: saved.length > 0,
    run: () => {
      const c = catalogue.all().find((x) => x.name === name);
      if (c) invoke(c);
    },
  };
}

async function saveView(): Promise<void> {
  await cameraReported();
  try {
    const answer = await api.run('views.save');
    const name = (answer.result as { saved?: string } | null)?.saved;
    if (name) notice(fill(T.saved, { name }), 'ok');
  } catch {
    await runCommand('views.save');
  }
  await refreshSaved();
}

function items(): RowAction[] {
  const ortho = viewExtras()?.orthographic() ?? false;
  const projection = (to: boolean, label: string): RowAction => ({
    id: `projection:${to ? 'o' : 'p'}`, label, icon: mark(ortho === to), keys: to === ortho ? undefined : commands.get('view.projection')?.keys, hint: T.projectionHint,
    enabled: !!viewExtras(), run: () => { if (ortho !== to) commands.run('view.projection'); },
  });
  const value = settings.value;
  return [
    ...PRESETS.map((id) => windowItem(id, 'cube')),
    windowItem('view.fit', 'fit'),
    windowItem('view.fitSelection', 'fit'),
    projection(false, T.perspective),
    projection(true, T.orthographic),
    ...LAYOUT_COMMANDS.map(([layout, id]) => windowItem(id, 'blank', undefined, viewport()?.layout() === layout)),
    ...saved.map((v): RowAction => ({ id: `saved:${v.name}`, label: v.name, icon: 'view', hint: T.goHint, run: () => { void runCommand('views.goto', { name: v.name }); } })),
    { id: 'saved.new', label: T.save, icon: 'add', hint: T.saveHint, enabled: docStore.ready, run: () => { void saveView(); } },
    form('views.rename', T.rename, 'blank'),
    form('views.delete', T.remove, 'blank'),
    windowItem('snap.toggle', 'snap', T.snap, value.snap),
    windowItem('overlap.toggle', 'overlap', T.overlap, value.overlap),
    windowItem('step.fade', 'fade', T.fade, fadeOn()),
  ];
}

onShellMounted(({ hosts }) => {
  const button = el<HTMLButtonElement>(`<button class="ui-icon-btn ui-view-menu-btn" type="button" aria-haspopup="menu" aria-expanded="false">${icon('view')}</button>`);
  button.title = T.button;
  button.setAttribute('aria-label', T.button);
  hosts.hud.append(button);
  let open = false;

  const shut = (): void => {
    open = false;
    setAttr(button, 'aria-expanded', 'false');
  };

  const show = (): void => {
    openRowMenu(items(), { x: 0, y: 0 }, button, T.label);
    const box = document.querySelector<HTMLElement>('.ui-row-menu');
    if (!box) return;
    const r = button.getBoundingClientRect();
    box.style.left = `${Math.max(0, Math.min(r.right - box.offsetWidth, window.innerWidth - box.offsetWidth))}px`;
    box.style.top = `${Math.max(0, r.top - box.offsetHeight - GAP)}px`;
    open = true;
    setAttr(button, 'aria-expanded', 'true');
    const watch = new MutationObserver(() => {
      if (!box.hidden) return;
      watch.disconnect();
      shut();
    });
    watch.observe(box, { attributes: true, attributeFilter: ['hidden'] });
  };

  button.addEventListener('pointerdown', (e) => { if (open) e.preventDefault(); });
  button.addEventListener('click', () => {
    if (open) { closeRowMenu(true); return; }
    show();
  });
  button.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    if (!open) show();
  });

  void refreshSaved();
  docStore.onChange((c) => { if (c.reset || c.changes?.order || c.before?.path !== docStore.state.path) void refreshSaved(); });
  button.addEventListener('pointerenter', () => { if (!open) void refreshSaved(); });
  button.addEventListener('focus', () => { if (!open) void refreshSaved(); });
});
