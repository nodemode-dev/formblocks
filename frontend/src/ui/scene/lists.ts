import { sceneObjects } from '../../view/scene-objects';
import type { LightKind } from '../../view/scene-types';
import { el, escapeHtml, setHidden } from '../dom';
import { icon } from '../icons';
import { notice } from '../notice';
import { iconAction, panelList, type ListItem, type PanelList } from '../panel-parts';
import { SC } from '../scene-strings';
import { fill } from '../strings';
import { endLook, lookingThrough, lookThrough, onLooking, renamedLook } from './look-through';
import { addCamera, addLight, choose, chosenThing, lightNamed, moveCamera, onSceneUi, removeThing, renameThing, scene, setLight, setScene } from './store';

const L = SC.lights;
const C = SC.cameras;

export const LIGHT_ICONS: Record<LightKind, string> = { point: 'lightPoint', spot: 'lightSpot', sun: 'lightSun' };
const KINDS: LightKind[] = ['point', 'spot', 'sun'];

export function newCamera(): void {
  void addCamera().then((name) => { if (name) notice(fill(C.added, { name }), 'ok'); });
}

const small = (id: string, label: string, glyph: string, run: (id: string) => void) => ({ id, label, icon: glyph, run });

export function mountLights(host: HTMLElement): void {
  const add = el(`<div class="ui-add-lights" role="group" aria-label="${escapeHtml(L.add)}">${KINDS.map((k) => `<button class="ui-btn ui-add-light" type="button" data-kind="${k}" title="${escapeHtml(L.kindHints[k] ?? '')}">${icon(LIGHT_ICONS[k])}<span>${escapeHtml(L.kinds[k] ?? k)}</span></button>`).join('')}</div>`);
  add.addEventListener('click', (e) => {
    const kind = KINDS.find((k) => k === (e.target as Element).closest<HTMLElement>('[data-kind]')?.dataset.kind);
    if (kind) void addLight(kind);
  });
  const label = el(`<div class="ui-add-label"><span>${escapeHtml(L.add)}</span></div>`);
  label.append(iconAction({ label: L.showAll, icon: 'fit', run: () => { endLook(false); sceneObjects()?.showAll(); } }));
  const none = el(`<p class="ui-note">${escapeHtml(L.none)}</p>`);
  const off = el(`<div class="ui-scene-off"><span class="ui-note">${escapeHtml(L.off)}</span><button class="ui-btn" type="button">${escapeHtml(L.turnOn)}</button></div>`);
  off.querySelector('button')?.addEventListener('click', () => { void setScene({ lights: true }); });
  const list = panelList({
    label: L.title,
    onSelect: (name) => choose({ what: 'light', name }),
    onRename: (name, to) => renameThing({ what: 'light', name }, to),
    onRemove: (name) => removeThing({ what: 'light', name }),
    actions: [
      { ...small('on', L.turn, 'eyeOff', (name) => { const l = lightNamed(name); if (l) void setLight(name, { enabled: !l.enabled }); }), iconOn: 'eye', on: (i: ListItem) => !i.dim, always: true },
      small('remove', SC.remove, 'delete', (name) => removeThing({ what: 'light', name })),
    ],
  });
  host.append(label, add, off, none, list.node);
  onSceneUi(() => {
    const { lights, settings } = scene();
    setHidden(none, lights.length > 0 || !settings.studio);
    setHidden(off, !lights.length || settings.lights);
    fillList(list, 'light', lights.map((l) => ({ id: l.name, label: l.name, icon: LIGHT_ICONS[l.kind], dim: !l.enabled || !settings.lights })));
  });
}

function fillList(list: PanelList, what: 'light' | 'camera', items: ListItem[]): void {
  const on = chosenThing();
  list.set(items, on?.what === what ? on.name : null);
}

export function mountCameras(host: HTMLElement): void {
  const none = el(`<p class="ui-note">${escapeHtml(C.none)}</p>`);
  const list = panelList({
    label: C.title,
    onSelect: (name) => choose({ what: 'camera', name }),
    onRename: (name, to) => { renamedLook(name, to); renameThing({ what: 'camera', name }, to); },
    onRemove: (name) => removeThing({ what: 'camera', name }),
    onMove: moveCamera,
    actions: [
      { ...small('look', C.go, 'lookThrough', (name) => { if (lookingThrough() === name) endLook(); else { choose({ what: 'camera', name }); lookThrough(name); } }), on: (i: ListItem) => i.id === lookingThrough(), always: true },
      small('remove', SC.remove, 'delete', (name) => removeThing({ what: 'camera', name })),
    ],
  });
  const add = el<HTMLButtonElement>(`<button class="ui-btn ui-add-camera" type="button">${icon('cameraAdd')}<span>${escapeHtml(C.add)}</span></button>`);
  add.addEventListener('click', newCamera);
  host.append(add, none, list.node);
  const paint = (): void => {
    const { cameras } = scene();
    setHidden(none, cameras.length > 0);
    fillList(list, 'camera', cameras.map((c) => ({ id: c.name, label: c.name, icon: 'camera', meta: `${Math.round(c.lens)} mm` })));
  };
  onSceneUi(paint);
  onLooking(paint);
}
