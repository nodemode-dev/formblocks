import './view-menu.css';
import { catalogue } from '../io/catalogue';
import { settings } from '../io/settings';
import { viewExtras } from '../view/extras';
import { commands } from './commands';
import { docStore } from './doc-store';
import { el, setAttr } from './dom';
import { icon } from './icons';
import { closeRowMenu, openRowMenu, rule, type RowAction } from './row-menu';
import { invoke, runCommand } from './run';
import { newCamera } from './scene/lists';
import { lookThrough } from './scene/look-through';
import { choose, scene } from './scene/store';
import { SC } from './scene-strings';
import { onShellMounted } from './shell';
import { fadeOn } from './step-strip';
import { viewport } from './model-view';
import { LAYOUT_COMMANDS } from './view-keys';
import { viewTools } from './view-tools';
import { S } from './strings';
import { workspace } from './workspaces';

const T = S.viewMenu;
const PRESETS = ['view.iso', 'view.front', 'view.back', 'view.left', 'view.right', 'view.top', 'view.bottom'];
const GAP = 4;

const mark = (on: boolean): string => (on ? 'check' : 'blank');

function windowItem(id: string, ic: string, label?: string, on?: boolean): RowAction {
  const c = commands.get(id);
  return { id, label: label ?? c?.title ?? id, icon: on === undefined ? ic : mark(on), keys: c?.keys, hint: c?.summary, enabled: !!c && commands.enabled(c), run: () => { commands.run(id); } };
}

function form(name: string, label: string, ic: string): RowAction {
  return {
    id: `form:${name}`, label, icon: ic, enabled: scene().cameras.length > 0,
    run: () => {
      const c = catalogue.all().find((x) => x.name === name);
      if (c) invoke(c);
    },
  };
}

function goTo(name: string): void {
  if (workspace() !== 'scene') { void runCommand('views.goto', { name }); return; }
  choose({ what: 'camera', name });
  lookThrough(name);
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
    rule('fit'),
    windowItem('view.fit', 'fit'),
    windowItem('view.fitSelection', 'fit'),
    rule('projection'),
    projection(false, T.perspective),
    projection(true, T.orthographic),
    rule('layout'),
    ...LAYOUT_COMMANDS.map(([layout, id]) => windowItem(id, 'blank', undefined, viewport()?.layout() === layout)),
    rule('saved'),
    ...scene().cameras.map((c): RowAction => ({ id: `saved:${c.name}`, label: c.name, icon: 'camera', hint: SC.cameras.go, run: () => goTo(c.name) })),
    { id: 'saved.new', label: SC.cameras.add, icon: 'cameraAdd', hint: T.saveHint, enabled: docStore.ready, run: newCamera },
    form('views.rename', SC.cameras.rename, 'blank'),
    form('views.delete', SC.cameras.remove, 'blank'),
    rule('snap'),
    windowItem('snap.toggle', 'snap', T.snap, value.snap),
    windowItem('overlap.toggle', 'overlap', T.overlap, value.overlap),
    windowItem('step.fade', 'fade', T.fade, fadeOn()),
    rule('arrange'),
    windowItem('view.arrange', 'panelFloat'),
  ];
}

onShellMounted(({ hosts }) => {
  const button = el<HTMLButtonElement>(`<button class="ui-icon-btn ui-view-menu-btn" type="button" aria-haspopup="menu" aria-expanded="false">${icon('view')}</button>`);
  button.title = T.button;
  button.setAttribute('aria-label', T.button);
  viewTools(hosts.hud).append(button);
  let open = false;

  const shut = (): void => {
    open = false;
    setAttr(button, 'aria-expanded', 'false');
  };

  const show = (): void => {
    const r = button.getBoundingClientRect();
    openRowMenu(items(), { x: r.right, y: r.top - GAP, above: true, end: true }, button, T.label);
    const box = document.querySelector<HTMLElement>('.ui-row-menu');
    if (!box) return;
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
});
