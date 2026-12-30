import { settings as saved } from '../../io/settings';
import { sceneLights, whenSceneLights } from '../../view/scene-lights';
import { sceneObjects, type ScenePlace } from '../../view/scene-objects';
import type { Aspect, LightKind, SceneCamera, SceneLight, SceneSettings, SceneThing } from '../../view/scene-types';
import type { Display } from '../mounts';
import { commands } from '../commands';
import { displayNow, setDisplay } from '../display';
import { docStore } from '../doc-store';
import { el, escapeHtml, q, setAttr, setClass, setDisabled, setHidden, setText, setTitle } from '../dom';
import { icon } from '../icons';
import { colourField, iconAction, panelRow, panelSection, segmented, selectField, sliderField, toggleField } from '../panel-parts';
import { R } from '../render-strings';
import { SC } from '../scene-strings';
import { S, fill } from '../strings';
import { LIGHT_ICONS } from './lists';
import { endLook, lookingThrough, lookThrough, onLooking, previewCamera, upFor } from './look-through';
import { marksInBuild, onMarksInBuild, setMarksInBuild } from './marks';
import { environmentPane, floorPane, glowPane } from './surroundings';
import { placeControl, vectorField } from './place';
import { aimThing, choose, chosenCamera, chosenLight, chosenThing, duplicateThing, onSceneUi, placeThing, removeThing, scene, setCamera, setLight, setScene } from './store';
import { cameraLink } from '../../view/camera-link';

const STUD = 20;
const LIGHT_COLOURS: Array<[string, string]> = [['candle', '#ff9a4d'], ['warm', '#ffc78a'], ['soft', '#ffe8cc'], ['white', '#ffffff'], ['cool', '#dbe8ff'], ['sky', '#a9c8ff'], ['pink', '#ff7ac8']];
const LENSES: Array<[string, number]> = [['wide', 24], ['normal', 50], ['close', 85]];
const SHAPES: Aspect[] = ['free', '16:9', '4:3', '1:1', 'page', '9:16'];
const SHAPE_SIZE: Record<Aspect, [number, number]> = { free: [18, 13], '16:9': [20, 11], '4:3': [17, 13], '1:1': [14, 14], page: [12, 16], '9:16': [9, 16] };
const BLUR_LEAST = 32;

const blurOf = (aperture: number): number => (aperture <= 0 ? 0 : Math.max(1, Math.min(100, Math.round((1 - Math.log(aperture) / Math.log(BLUR_LEAST)) * 100))));
const apertureOf = (blur: number): number => (blur <= 0 ? 0 : Math.max(0.7, Math.round(BLUR_LEAST ** (1 - blur / 100) * 100) / 100));
const fovOf = (lens: number): number => (2 * Math.atan(12 / lens) * 180) / Math.PI;

const button = (label: string, glyph: string, run: () => void, primary = false): HTMLButtonElement => {
  const b = el<HTMLButtonElement>(`<button class="ui-btn${primary ? ' ui-btn-primary' : ''}" type="button">${icon(glyph)}<span></span></button>`);
  setText(q(b, 'span:last-child'), label);
  b.addEventListener('click', run);
  return b;
};

const same = (get: () => SceneThing | null) => ({ name: (): string => get()?.name ?? '' });

function preview(thing: SceneThing, place: ScenePlace): void {
  sceneObjects()?.follow(thing, place);
  if (thing.what === 'light') sceneLights()?.preview({ name: thing.name, scene: { position: place.position, target: place.target } });
  else {
    const c = chosenCamera();
    if (c) previewCamera(c.name, { ...place, up: upFor(place.position, place.target, c.roll) });
  }
}

function aimButton(): HTMLButtonElement {
  const b = button(SC.place.aim, 'pick', () => { const t = chosenThing(); if (t) aimThing(t); });
  const paint = (): void => {
    const some = docStore.state.selection.length > 0;
    setDisabled(b, !some);
    b.title = some ? '' : SC.place.aimNone;
  };
  docStore.onChange(paint);
  paint();
  return b;
}

function exactFields(): { node: HTMLElement; set(position: number[], target: number[]): void } {
  const what = same(chosenThing);
  const send = (light: Partial<SceneLight>, camera: Partial<SceneCamera>): void => {
    if (chosenThing()?.what === 'light') void setLight(what.name(), light);
    else void setCamera(what.name(), camera);
  };
  const at = vectorField({ label: SC.place.at, onChange: (v) => send({ position: v }, { position: v }) });
  const to = vectorField({ label: SC.place.towards, onChange: (v) => send({ target: v }, { focus: v }) });
  const section = panelSection({ title: SC.place.exact, keep: 'scene.exact', open: false });
  section.body.append(panelRow(`${SC.place.at} (LDU)`, at, { stack: true }).node, panelRow(`${SC.place.towards} (LDU)`, to, { stack: true }).node);
  return { node: section.node, set(p, t) { at.set(p); to.set(t); } };
}

function lightPane(): { node: HTMLElement; paint(l: SceneLight): void } {
  const T = SC.light;
  const node = el('<div class="ui-scene-pane"></div>');
  const name = (): string => chosenLight()?.name ?? '';
  const type = segmented<LightKind>({ label: T.type, value: 'point', options: (['point', 'spot', 'sun'] as const).map((k) => ({ value: k, label: SC.lights.kinds[k] ?? k, icon: LIGHT_ICONS[k], title: SC.lights.kindHints[k] })), onChange: (kind) => { void setLight(name(), { kind }); } });
  const strength = sliderField({ label: T.strength, min: 0, max: 100, value: 50, first: 50, onInput: (power) => sceneLights()?.preview({ name: name(), power }), onChange: (power) => { void setLight(name(), { power }); } });
  const show = (colour: string): void => {
    sceneLights()?.preview({ name: name(), colour });
  };
  const swatches = el(`<div class="ui-swatches" role="group" aria-label="${escapeHtml(T.colour)}">${LIGHT_COLOURS.map(([id, hex]) => `<button class="ui-light-swatch" type="button" data-hex="${hex}" title="${escapeHtml(T.swatches[id] ?? id)}" aria-label="${escapeHtml(T.swatches[id] ?? id)}"></button>`).join('')}</div>`);
  for (const b of swatches.querySelectorAll<HTMLElement>('[data-hex]')) b.style.setProperty('--mark-light', b.dataset.hex ?? '');
  swatches.addEventListener('click', (e) => {
    const hex = (e.target as Element).closest<HTMLElement>('[data-hex]')?.dataset.hex;
    if (hex) void setLight(name(), { colour: hex.toUpperCase() });
  });
  const colour = colourField({ label: T.colour, value: '#ffffff', onInput: show, onChange: (hex) => { void setLight(name(), { colour: hex.toUpperCase() }); } });
  const cone = sliderField({ label: T.cone, min: 5, max: 150, typeMin: 1, typeMax: 179, value: 45, unit: '\u00b0', onInput: (angle) => { sceneObjects()?.widen(angle); sceneLights()?.preview({ name: name(), angle }); }, onChange: (angle) => { void setLight(name(), { angle }); } });
  const soft = sliderField({ label: T.softness, min: 0, max: 100, value: 50, first: 50, unit: '%', onInput: (v) => sceneLights()?.preview({ name: name(), softness: v / 100 }), onChange: (v) => { void setLight(name(), { softness: v / 100 }); } });
  const shadow = toggleField({ label: T.shadow, value: true, onChange: (on) => { void setLight(name(), { shadow: on }); } });
  const beam = sliderField({ label: T.beam, min: 0, max: 100, value: 0, first: 0, unit: '%', onInput: (v) => sceneLights()?.preview({ name: name(), beam: v / 100 }), onChange: (v) => { void setLight(name(), { beam: v / 100 }); } });
  const beamRow = panelRow(T.beam, beam, { note: T.beamNote });
  const coneRow = panelRow(T.cone, cone);
  const shadowRow = panelRow(T.shadow, shadow);
  const main = panelSection({ title: SC.lights.one, keep: 'scene.light' });
  main.body.append(panelRow(T.type, type, { stack: true }).node, panelRow(T.strength, strength).node, panelRow(T.colour, swatches, { stack: true }).node, colour.node, coneRow.node, panelRow(T.softness, soft).node, shadowRow.node, beamRow.node);

  const place = placeControl({
    highest: 90,
    onInput: (p) => { const l = chosenLight(); if (l) preview({ what: 'light', name: l.name }, p); },
    onChange: (p) => { const l = chosenLight(); if (l) void placeThing({ what: 'light', name: l.name }, { position: p.position }); },
  });
  const aim = aimButton();
  const stand = panelSection({ title: SC.place.light, keep: 'scene.stand' });
  stand.body.append(...place.nodes, aim);
  const exact = exactFields();
  node.append(main.node, stand.node, exact.node);
  let plain: string[] = [];
  const paint = (l: SceneLight): void => {
    type.set(l.kind);
    strength.set(l.power);
    colour.set(l.colour);
    for (const b of swatches.querySelectorAll<HTMLElement>('[data-hex]')) {
      const on = b.dataset.hex === l.colour.toLowerCase();
      setClass(b, 'is-on', on);
      setAttr(b, 'aria-pressed', String(on));
    }
    cone.set(l.angle);
    setHidden(coneRow.node, l.kind !== 'spot');
    setHidden(beamRow.node, l.kind !== 'spot');
    beam.set(l.beam * 100);
    soft.set(l.softness * 100);
    shadow.set(l.shadow);
    shadowRow.setNote(!l.shadow ? '' : scene().settings.shadows === 'off' ? T.shadowsOff : plain.includes(l.name) ? T.noShadow : '');
    place.set(l.scene, { distance: l.kind !== 'sun', colour: l.colour });
    setHidden(aim, l.kind === 'point');
    exact.set(l.position, l.target);
  };
  whenSceneLights((lights) => {
    const heard = (): void => { plain = lights.report().plain; const l = chosenLight(); if (l) paint(l); };
    lights.onReport(heard);
    heard();
  });
  return { node, paint };
}

function cameraPane(): { node: HTMLElement; paint(c: SceneCamera): void } {
  const T = SC.camera;
  const node = el('<div class="ui-scene-pane"></div>');
  const name = (): string => chosenCamera()?.name ?? '';
  const look = button(T.through, 'lookThrough', () => { if (lookingThrough() === name()) endLook(); else lookThrough(name()); }, true);
  const update = button(T.update, 'camera', () => {
    const p = cameraLink()?.pose();
    const c = chosenCamera();
    if (!p || !c) return;
    const projection = p.orthographic ? 'orthographic' : 'perspective';
    void setCamera(c.name, { fov: p.fov, projection, scene: { position: p.position, target: p.target, up: p.up } }, { position: p.position, focus: p.target, up: p.up, fov: p.fov, projection, axes: 'scene' });
  });
  update.title = T.updateHint;
  const acts = el('<div class="ui-scene-acts"></div>');
  acts.append(look, update);

  const lensChanged = (lens: number): void => { void setCamera(name(), { lens, fov: fovOf(lens) }, { lens }); };
  const lens = sliderField({ label: T.lens, min: 12, max: 120, typeMin: 10, typeMax: 138, value: 33, unit: 'mm', onInput: (v) => previewCamera(name(), { fov: fovOf(v) }), onChange: lensChanged });
  lens.node.classList.add('ui-lens');
  const kinds = el(`<div class="ui-display-seg ui-pp-seg" role="group" aria-label="${escapeHtml(T.lens)}">${LENSES.map(([id, mm]) => `<button class="ui-display-opt" type="button" data-mm="${mm}"><span>${escapeHtml(T.lenses[id] ?? id)}</span></button>`).join('')}</div>`);
  kinds.addEventListener('click', (e) => {
    const mm = Number((e.target as Element).closest<HTMLElement>('[data-mm]')?.dataset.mm);
    if (mm) lensChanged(mm);
  });
  const lensBox = el('<div class="ui-stacked"></div>');
  lensBox.append(kinds, lens.node);
  const depth = segmented({ label: T.projection, value: 'perspective', options: [{ value: 'perspective', label: T.natural, title: S.viewMenu.perspective }, { value: 'orthographic', label: T.flat, title: S.viewMenu.orthographic }], onChange: (projection) => { void setCamera(name(), { projection }); } });
  const roll = sliderField({ label: T.roll, min: -45, max: 45, typeMin: -180, typeMax: 180, value: 0, first: 0, unit: '\u00b0', onInput: (v) => { const c = chosenCamera(); if (c) previewCamera(c.name, { up: upFor(c.scene.position, c.scene.target, v) }); }, onChange: (v) => { const c = chosenCamera(); if (c) void setCamera(c.name, { roll: v, scene: { ...c.scene, up: upFor(c.scene.position, c.scene.target, v) } }, { roll: v }); } });
  const shapes = el(`<div class="ui-shapes" role="group" aria-label="${escapeHtml(T.shape)}">${SHAPES.map((a) => `<button class="ui-shape" type="button" data-aspect="${a}"><svg viewBox="0 0 24 18" aria-hidden="true"><rect x="${12 - SHAPE_SIZE[a][0] / 2}" y="${9 - SHAPE_SIZE[a][1] / 2}" width="${SHAPE_SIZE[a][0]}" height="${SHAPE_SIZE[a][1]}" rx="1.5"/></svg><span>${escapeHtml(T.shapes[a] ?? a)}</span></button>`).join('')}</div>`);
  shapes.addEventListener('click', (e) => {
    const aspect = SHAPES.find((a) => a === (e.target as Element).closest<HTMLElement>('[data-aspect]')?.dataset.aspect);
    if (aspect) void setCamera(name(), { aspect });
  });
  const main = panelSection({ title: SC.cameras.one, keep: 'scene.camera' });
  main.body.append(acts, panelRow(T.lens, lensBox, { stack: true }).node, panelRow(T.shape, shapes, { stack: true }).node, panelRow(T.projection, depth).node, panelRow(T.roll, roll).node);

  const blur = sliderField({ label: T.blur, min: 0, max: 100, value: 0, first: 0, unit: '%', onChange: (v) => { void setCamera(name(), { aperture: apertureOf(v) }); } });
  const focus = button(T.focus, 'blur', () => {
    const c = chosenCamera();
    const at = sceneObjects()?.middleOf(docStore.state.selection);
    if (!c || !at) return;
    const line = c.scene.target.map((n, i) => n - (c.scene.position[i] ?? 0));
    const far = Math.hypot(...line) || 1;
    const along = at.reduce((s, n, i) => s + ((n - (c.scene.position[i] ?? 0)) * (line[i] ?? 0)) / far, 0);
    if (along > 1) void setCamera(c.name, { focus_distance: Math.round(along * 10) / 10 });
  });
  const focusNote = el('<p class="ui-note"></p>');
  const depthSec = panelSection({ title: T.blur, keep: 'scene.blur' });
  depthSec.body.append(blur.node, focus, focusNote);
  const canFocus = (): void => { const some = docStore.state.selection.length > 0; setDisabled(focus, !some); focus.title = some ? '' : SC.place.aimNone; };
  docStore.onChange(canFocus);
  canFocus();

  const place = placeControl({
    highest: 89,
    onInput: (p) => { const c = chosenCamera(); if (c) preview({ what: 'camera', name: c.name }, p); },
    onChange: (p) => { const c = chosenCamera(); if (c) void placeThing({ what: 'camera', name: c.name }, { position: p.position }); },
  });
  const stand = panelSection({ title: SC.place.light, keep: 'scene.camera-stand' });
  stand.body.append(...place.nodes, aimButton());
  const exact = exactFields();
  node.append(main.node, stand.node, depthSec.node, exact.node);
  let shown: SceneCamera | null = null;
  const paint = (c: SceneCamera): void => {
    shown = c;
    const on = lookingThrough() === c.name;
    setText(q(look, 'span:last-child'), on ? SC.looking.done : T.through);
    setDisabled(update, on);
    lens.set(c.lens);
    for (const b of kinds.querySelectorAll<HTMLElement>('[data-mm]')) setClass(b, 'is-on', Math.abs(Number(b.dataset.mm) - c.lens) < 1);
    for (const b of kinds.querySelectorAll<HTMLElement>('[data-mm]')) setAttr(b, 'aria-pressed', String(b.classList.contains('is-on')));
    for (const b of shapes.querySelectorAll<HTMLElement>('[data-aspect]')) {
      setClass(b, 'is-on', b.dataset.aspect === c.aspect);
      setAttr(b, 'aria-pressed', String(b.dataset.aspect === c.aspect));
    }
    depth.set(c.projection);
    roll.set(c.roll);
    blur.set(blurOf(c.aperture));
    setText(focusNote, `${c.focus_distance > 0 ? fill(T.focusSet, { n: Math.round((c.focus_distance / STUD) * 10) / 10 }) : T.focusNone} ${T.blurNote}`);
    place.set(c.scene, { distance: true, colour: '' });
    exact.set(c.position, c.focus);
  };
  onLooking(() => { if (shown && !node.hidden) paint(shown); });
  return { node, paint };
}

function scenePane(): { node: HTMLElement; paint(): void } {
  const T = SC.scene;
  const node = el('<div class="ui-scene-pane"></div>');
  const show = (change: Partial<SceneSettings>): void => sceneLights()?.previewSettings(change);
  const studio = toggleField({ label: T.studio, value: true, onChange: (on) => { void setScene({ studio: on }); } });
  const ambient = sliderField({ label: T.ambient, min: 0, max: 200, value: 100, first: 100, unit: '%', onInput: (v) => show({ ambient: v }), onChange: (v) => { void setScene({ ambient: v }); } });
  const exposure = sliderField({ label: T.exposure, min: -3, max: 3, step: 0.1, value: 0, first: 0, onInput: (v) => show({ exposure: v }), onChange: (v) => { void setScene({ exposure: v }); } });
  const levels = (['off', 'low', 'medium', 'high'] as const).map((v) => ({ value: v, label: T.levels[v] ?? v }));
  const shadows = segmented<SceneSettings['shadows']>({ label: T.shadows, value: 'off', options: levels, onChange: (v) => { void setScene({ shadows: v }); } });
  const backs = (['display', 'studio', 'sky', 'dark', 'white', 'environment'] as const).map((v) => ({ value: v, label: T.backgrounds[v] ?? v }));
  const background = selectField<SceneSettings['background']>({ label: T.background, value: 'display', options: backs, onChange: (v) => { void setScene({ background: v }); } });
  const light = panelSection({ title: T.light, keep: 'scene.settings' });
  const studioRow = panelRow(T.studio, studio);
  const around = [environmentPane(), floorPane(), glowPane()] as const;
  const ambientRow = panelRow(T.ambient, ambient);
  light.body.append(studioRow.node, ambientRow.node, panelRow(T.exposure, exposure).node, panelRow(T.shadows, shadows, { stack: true }).node, panelRow(T.background, background).node);

  const D = S.display;
  const style = selectField<Display['style']>({ label: D.labels.style ?? '', value: 'edges', options: (['edges', 'shaded', 'flat', 'wireframe', 'xray'] as const).map((v) => ({ value: v, label: D.values[v] ?? v })), onChange: (v) => setDisplay({ style: v }) });
  const flips = ([['realistic', R.realistic.on], ['smooth', D.values.smooth ?? ''], ['grid', D.values.grid ?? ''], ['axes', D.values.axes ?? ''], ['ground', T.solid]] as const).map(([key, label]) => ({ key, label, field: toggleField({ label, value: false, onChange: (on) => setDisplay({ [key]: on }) }) }));
  const marks = toggleField({ label: T.marks, value: marksInBuild(), onChange: setMarksInBuild });
  const look = panelSection({ title: T.look, keep: 'scene.look' });
  const markRow = panelRow(T.marks, marks);
  markRow.node.classList.add('ui-wide-label');
  look.body.append(panelRow(D.labels.style ?? '', style).node, ...flips.map((f) => panelRow(f.label, f.field).node), markRow.node, button(D.more, 'gear', () => { commands.run('prefs.space'); }));
  node.append(around[0].node, light.node, around[1].node, around[2].node, look.node);
  const paintDisplay = (): void => {
    const d = displayNow();
    style.set(d.style);
    for (const f of flips) f.field.set(d[f.key]);
  };
  saved.onChange(paintDisplay);
  onMarksInBuild(() => marks.set(marksInBuild()));
  paintDisplay();
  return {
    node,
    paint() {
      const s = scene().settings;
      studio.set(s.studio);
      ambient.set(s.ambient);
      exposure.set(s.exposure);
      shadows.set(s.shadows);
      background.set(s.background);
      const lit = s.environment !== '';
      studio.setDisabled(lit);
      ambient.setDisabled(lit);
      for (const row of [studioRow, ambientRow]) setTitle(row.node, lit ? T.surrounded : '');
      for (const pane of around) pane.paint(s);
    },
  };
}

export function mountSettings(host: HTMLElement): void {
  const head = el(`<header class="ui-pp-head ui-scene-head"><button class="ui-icon-btn ui-scene-back" type="button" title="${escapeHtml(SC.back)}" aria-label="${escapeHtml(SC.back)}">${icon('chevronLeft')}</button><span class="ui-scene-sign">${icon('wsScene')}</span><h2 class="ui-pp-title" data-no-i18n></h2><div class="ui-pp-acts"></div></header>`);
  const title = q(head, '.ui-pp-title');
  const sign = q(head, '.ui-scene-sign');
  const back = q<HTMLButtonElement>(head, '.ui-scene-back');
  const acts = q(head, '.ui-pp-acts');
  const withChosen = (fn: (t: SceneThing) => void) => () => { const t = chosenThing(); if (t) fn(t); };
  acts.append(iconAction({ label: SC.duplicate, icon: 'duplicate', run: withChosen((t) => { void duplicateThing(t); }) }), iconAction({ label: SC.remove, icon: 'delete', run: withChosen(removeThing) }));
  back.addEventListener('click', () => choose(null));
  const scroll = el('<div class="ui-pp-scroll"></div>');
  const box = el('<div class="ui-pp"></div>');
  const light = lightPane();
  const camera = cameraPane();
  const plain = scenePane();
  scroll.append(plain.node, light.node, camera.node);
  box.append(head, scroll);
  host.append(box);
  let was = '';
  onSceneUi(() => {
    const l = chosenLight();
    const c = chosenCamera();
    setHidden(light.node, !l);
    setHidden(camera.node, !c);
    setHidden(plain.node, !!l || !!c);
    const own = !!l || !!c;
    setHidden(back, !own);
    setHidden(sign, own);
    setHidden(acts, !own);
    setText(title, l?.name ?? c?.name ?? SC.scene.title);
    if (l) light.paint(l);
    if (c) camera.paint(c);
    plain.paint();
    const now = l ? `l:${l.name}` : c ? `c:${c.name}` : '';
    if (now !== was) scroll.scrollTop = 0;
    was = now;
  });
}
