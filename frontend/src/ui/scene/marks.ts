import { whenExtras } from '../../view/extras';
import { sceneLights } from '../../view/scene-lights';
import { whenSceneObjects, type SceneMark } from '../../view/scene-objects';
import type { Aspect } from '../../view/scene-types';
import { store, stored } from '../dom';
import { icon } from '../icons';
import { SC } from '../scene-strings';
import { onWorkspace, showSide, sidesAreDrawers, workspace } from '../workspaces';
import { LIGHT_ICONS } from './lists';
import { lookingThrough, lookThrough, onLooking, previewCamera, upFor } from './look-through';
import { cameraNamed, choose, chosenThing, onSceneUi, placeThing, removeThing, scene } from './store';

const KEY = 'formblocks.sceneMarks';
export const RATIO: Record<Aspect, number | null> = { free: null, '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:3': 4 / 3, page: 210 / 297 };

let inBuild = stored(KEY) === 'on';
let playing = false;
const watchers = new Set<() => void>();

export const marksInBuild = (): boolean => inBuild;
export function onMarksInBuild(fn: () => void): void { watchers.add(fn); }
export function setMarksInBuild(on: boolean): void {
  if (on === inBuild) return;
  inBuild = on;
  store(KEY, on ? 'on' : 'off');
  for (const fn of watchers) fn();
}

function marks(): SceneMark[] {
  const { lights, cameras, settings } = scene();
  return [
    ...lights.map((l): SceneMark => ({
      thing: { what: 'light', name: l.name }, kind: l.kind, glyph: icon(LIGHT_ICONS[l.kind]), label: `${SC.lights.one}: ${l.name}`, colour: l.colour, enabled: l.enabled && settings.lights,
      position: l.scene.position, target: l.scene.target, angle: l.angle, range: l.range, up: [0, 1, 0], aspect: null, orthographic: false,
    })),
    ...cameras.map((c): SceneMark => ({
      thing: { what: 'camera', name: c.name }, kind: 'camera', glyph: icon('camera'), label: `${SC.cameras.one}: ${c.name}`, colour: '', enabled: true,
      position: c.scene.position, target: c.scene.target, angle: c.fov, range: 0, up: c.scene.up, aspect: RATIO[c.aspect], orthographic: c.projection === 'orthographic',
    })),
  ];
}

export function startMarks(): void {
  whenSceneObjects((objects) => {
    const paint = (): void => {
      const here = workspace();
      objects.set({ shown: !playing && (here === 'scene' || (here === 'build' && inBuild)), marks: marks(), chosen: chosenThing(), through: lookingThrough() });
    };
    objects.setPort({
      words: { aim: SC.place.aimDot },
      choose,
      open: (thing) => {
        choose(thing);
        if (thing.what === 'camera') lookThrough(thing.name);
        else if (sidesAreDrawers()) showSide('right');
      },
      preview: (thing, place) => {
        if (thing.what === 'light') sceneLights()?.preview(place ? { name: thing.name, scene: { position: place.position, target: place.target } } : null);
        else if (place) previewCamera(thing.name, { ...place, up: upFor(place.position, place.target, cameraNamed(thing.name)?.roll ?? 0) });
      },
      commit: (thing, place) => { void placeThing(thing, place); },
      remove: removeThing,
    });
    onSceneUi(paint);
    onWorkspace(paint);
    onLooking(paint);
    onMarksInBuild(paint);
    whenExtras((x) => x.player.onChange((s) => {
      const now = s.kind !== null;
      if (now === playing) return;
      playing = now;
      paint();
    }));
  });
}
