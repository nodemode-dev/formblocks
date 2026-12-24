import { viewExtras } from '../view/extras';
import { commands, keyLabel, type WindowCommand } from './commands';
import { docStore } from './doc-store';
import { el, setAttr, setClass, store, stored } from './dom';
import { icon } from './icons';
import { onShellMounted } from './shell';
import { cameraReported } from './camera-sync';
import { fitView, setView, viewport, whenViewport } from './model-view';
import { runCommand } from './run';
import type { Layout, ViewName } from './mounts';
import { S } from './strings';
import { onDrawer, onWorkspace, openDrawer, toggleSides, workspace } from './workspaces';

const T = S.view;
const KEY = 'formblocks.clearView';
const has = (): boolean => viewport() !== null;

const views: Array<[ViewName, string, { title: string; summary: string }]> = [
  ['front', 'Alt+1', T.front],
  ['back', 'Alt+2', T.back],
  ['left', 'Alt+3', T.left],
  ['right', 'Alt+4', T.right],
  ['top', 'Alt+5', T.top],
  ['bottom', 'Alt+6', T.bottom],
  ['iso', 'Alt+0', T.corner],
];

export const LAYOUT_COMMANDS: Array<[Layout, string, string, string]> = [
  ['single', 'view.layoutSingle', 'layoutSingle', 'Alt+7'],
  ['quad', 'view.layoutQuad', 'layoutQuad', 'Alt+8'],
  ['horizontal', 'view.layoutHorizontal', 'layoutHorizontal', 'Alt+9'],
  ['vertical', 'view.layoutVertical', 'layoutVertical', ''],
];

function clearState(): 'on' | 'off' | null {
  const v = document.documentElement.dataset.clear;
  return v === 'on' || v === 'off' ? v : null;
}

function narrow(): boolean { return window.matchMedia('(max-width: 1023px)').matches; }

function toggleClear(): void {
  if (narrow() && workspace() !== 'build') { toggleSides(); return; }
  const shownNow = clearState() === 'off' || (clearState() === null && !narrow());
  const next = shownNow ? 'on' : 'off';
  document.documentElement.dataset.clear = next;
  store(KEY, next);
}

const kept = stored(KEY);
if (kept === 'on' || kept === 'off') document.documentElement.dataset.clear = kept;

const cmd = (id: string, words: { title: string; summary: string }, ic: string, keys: string, run: () => void, enabled?: () => boolean): WindowCommand =>
  ({ id, title: words.title, summary: words.summary, icon: ic, group: S.group.view, keys, run, ...(enabled ? { enabled } : {}) });

commands.add(
  cmd('view.fit', T.fit, 'fit', 'F', fitView, has),
  cmd('view.fitSelection', S.walk.fitSelection, 'fit', 'Shift+F', () => { viewExtras()?.fitTo(docStore.state.selection); }, () => has() && docStore.state.selection.length > 0),
  ...views.map(([name, keys, words]) => cmd(`view.${name}`, words, 'cube', keys, () => setView(name), has)),
  cmd('view.clear', T.clear, 'columns', 'Mod+\\', toggleClear),
  cmd('submodel.alone', T.alone, 'isolate', 'Shift+O', () => { const v = viewport(); if (v) v.setAlone(!v.alone()); }, () => has() && docStore.state.editing.length > 1),
  cmd('step.cameraSet', T.stepCamera, 'cameraAdd', 'Shift+C', () => { void cameraReported().then(() => runCommand('step.camera_set')); }, has),
  cmd('step.cameraClear', T.stepCameraClear, 'camera', '', () => { void runCommand('step.camera_clear'); }, has),
  ...LAYOUT_COMMANDS.map(([layout, id, ic, keys]) => ({ ...cmd(id, T[layout], ic, keys, () => viewport()?.setLayout(layout), has), ...(keys ? {} : { keys: undefined }) })),
);

onShellMounted(({ hosts }) => {
  const group = el(`<div class="ui-layout-group" role="group" aria-label="${T.layouts}"></div>`);
  const buttons = LAYOUT_COMMANDS.map(([layout, id, ic, keys]) => {
    const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" data-cmd="${id}">${icon(ic)}</button>`);
    b.title = keys ? `${T[layout].title} · ${keyLabel(keys)}` : T[layout].title;
    b.setAttribute('aria-label', T[layout].title);
    b.addEventListener('click', () => commands.run(id));
    group.append(b);
    return [layout, b] as const;
  });
  hosts.hud.append(group);
  const paint = (now: Layout): void => {
    for (const [layout, b] of buttons) {
      setClass(b, 'is-on', layout === now);
      setAttr(b, 'aria-pressed', String(layout === now));
    }
  };
  whenViewport((v) => {
    v.onLayout(paint);
    paint(v.layout());
  });
});

onShellMounted(({ hosts }) => {
  const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" data-cmd="view.clear">${icon('columns')}</button>`);
  b.title = `${T.clear.title} · ${keyLabel('Mod+\\')}`;
  b.setAttribute('aria-label', T.clear.title);
  hosts.tools.prepend(b);
  const paint = (): void => {
    const open = narrow() && workspace() !== 'build' ? openDrawer() !== '' : clearState() === 'off' || (clearState() === null && !narrow());
    setClass(b, 'is-on', open);
    setAttr(b, 'aria-pressed', String(open));
  };
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-clear'] });
  window.matchMedia('(max-width: 1023px)').addEventListener('change', paint);
  onWorkspace(paint);
  onDrawer(paint);
  paint();
});
