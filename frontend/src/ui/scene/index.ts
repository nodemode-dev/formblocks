import '../../styles/scene.css';
import { SHAPES } from '../../view/frame-guide';
import { sceneObjects } from '../../view/scene-objects';
import { commands } from '../commands';
import { docStore } from '../doc-store';
import { el } from '../dom';
import { registerPanel, showPanel } from '../dock-panels';
import { setDisplayPlace } from '../display';
import { SC } from '../scene-strings';
import { S } from '../strings';
import { onFirstShow, openWorkspace, workspace } from '../workspaces';
import { mountCameras, mountLights, newCamera } from './lists';
import { setPictureEye } from '../picture-core';
import { endLook, lookingThrough, mountLookBar, poseOf } from './look-through';
import { marksInBuild, setMarksInBuild, startMarks } from './marks';
import { reveal } from './reveal';
import { mountSettings } from './settings';
import { mountSetups } from './setups';
import { cameraNamed, choose, chosenThing, onSceneUi, removeThing } from './store';
import { mountStrip } from './strip';

const padded = (host: HTMLElement, fill: (box: HTMLElement) => void): void => {
  const scroll = el('<div class="ui-pp-scroll ui-scene-list"></div>');
  fill(scroll);
  host.append(scroll);
};

registerPanel({ id: 'scene.setups', title: SC.setups.title, icon: 'lightRig', home: { workspace: 'scene', side: 'left', order: 10 }, least: 96, first: 244, mount: (host) => padded(host, mountSetups) });
registerPanel({ id: 'scene.lights', title: SC.lights.title, icon: 'lightPoint', home: { workspace: 'scene', side: 'left', order: 20, group: 'objects' }, least: 120, grows: true, mount: (host) => padded(host, mountLights) });
registerPanel({ id: 'scene.cameras', title: SC.cameras.title, icon: 'camera', home: { workspace: 'scene', side: 'left', order: 30, group: 'objects' }, least: 120, grows: true, mount: (host) => padded(host, mountCameras) });
registerPanel({ id: 'scene.settings', title: SC.scene.panel, icon: 'wsScene', home: { workspace: 'scene', side: 'right', order: 10 }, least: 200, grows: true, mount: mountSettings });

onFirstShow('scene', ({ centre, bottom }) => {
  mountLookBar(centre);
  mountStrip(bottom);
});

startMarks();

let shown: 'light' | 'camera' | null = null;
onSceneUi(() => {
  const what = chosenThing()?.what ?? null;
  if (what === shown) return;
  shown = what;
  if (what) reveal(what);
});

setPictureEye(() => {
  const c = cameraNamed(lookingThrough() ?? '');
  return c ? { pose: { ...poseOf(c), aperture: c.aperture, opening: c.opening, focus_distance: c.focus_distance }, ratio: SHAPES[c.aspect] } : null;
});

setDisplayPlace(() => {
  if (workspace() !== 'scene') return false;
  choose(null);
  showPanel('scene.settings');
  return true;
});

commands.add(
  { id: 'scene.marks', title: SC.cmd.marks.title, summary: SC.cmd.marks.summary, group: S.group.view, icon: 'lightPoint', checked: marksInBuild, run: () => setMarksInBuild(!marksInBuild()) },
  { id: 'scene.addCamera', title: SC.cmd.addCamera.title, summary: SC.cmd.addCamera.summary, group: S.group.view, icon: 'cameraAdd', enabled: () => docStore.ready, run: () => { openWorkspace('scene'); newCamera(); } },
);

const typing = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

window.addEventListener('keydown', (e) => {
  if (workspace() !== 'scene' || sceneObjects()?.dragging || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.ui-menu:not([hidden]), .ui-scrim:not([hidden])')) return;
  const thing = chosenThing();
  if ((e.key === 'Delete' || e.key === 'Backspace') && thing && !docStore.state.selection.length) removeThing(thing);
  else if (e.key === 'Escape' && lookingThrough()) endLook();
  else if (e.key === 'Escape' && thing && !docStore.state.selection.length) choose(null);
  else return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
