import '../../styles/materials.css';
import { bytes, call } from '../../io/api';
import { sceneLights } from '../../view/scene-lights';
import type { SceneSettings } from '../../view/scene-types';
import { el, escapeHtml, q, setAttr, setClass, setHidden, setText } from '../dom';
import { icon } from '../icons';
import { openMaterials } from '../materials';
import { nameOf } from '../materials/library';
import { colourField, panelRow, panelSection, sliderField, selectField, toggleField } from '../panel-parts';
import { SC } from '../scene-strings';
import { fill } from '../strings';
import { scene, setScene } from './store';

interface Environment { id: string; name: string; kind: string; by: string; source: string }
interface Pane { node: HTMLElement; paint(s: SceneSettings): void }

const STUD = 20;
const show = (change: Partial<SceneSettings>): void => sceneLights()?.previewSettings(change);
const send = (change: Partial<SceneSettings>): void => { void setScene(change); };

/** Photographed places all round the model: one press lights it with the place and shows the place behind it. */
export function environmentPane(): Pane {
  const T = SC.environment;
  const section = panelSection({ title: T.title, keep: 'scene.environment' });
  const grid = el(`<div class="ui-envs" role="group" aria-label="${escapeHtml(T.title)}"></div>`);
  const card = (id: string, name: string, hint: string): HTMLButtonElement => {
    const b = el<HTMLButtonElement>(`<button class="ui-env" type="button" aria-pressed="false" title="${escapeHtml(hint)}"><span class="ui-env-pic">${id ? '' : icon('lightRig')}</span><span class="ui-env-name" ${id ? 'data-no-i18n' : ''}>${escapeHtml(name)}</span></button>`);
    b.dataset.env = id;
    return b;
  };
  const cards: HTMLButtonElement[] = [card('', T.none, T.noneHint)];
  grid.append(...cards);
  const turn = sliderField({ label: T.turn, min: 0, max: 360, value: 0, first: 0, unit: '\u00b0', onInput: (v) => show({ environment_turn: v }), onChange: (v) => send({ environment_turn: v }) });
  const light = sliderField({ label: T.light, min: 0, max: 200, typeMax: 400, value: 100, first: 100, unit: '%', onInput: (v) => show({ environment_light: v }), onChange: (v) => send({ environment_light: v }) });
  const behind = toggleField({ label: T.behind, value: true, onChange: (on) => send({ background: on ? 'environment' : 'display' }) });
  const rows = [panelRow(T.turn, turn).node, panelRow(T.light, light).node, panelRow(T.behind, behind).node];
  const credit = el('<p class="ui-note ui-env-credit"></p>');
  section.body.append(grid, ...rows, credit);
  let known: Environment[] = [];
  const paint = (s: SceneSettings): void => {
    for (const b of cards) {
      const on = b.dataset.env === s.environment;
      setClass(b, 'is-on', on);
      setAttr(b, 'aria-pressed', String(on));
    }
    for (const c of [turn, light, behind]) c.setDisabled(!s.environment);
    turn.set(s.environment_turn);
    light.set(s.environment_light);
    behind.set(s.background === 'environment');
    const by = known.find((e) => e.id === s.environment);
    setText(credit, by ? fill(T.credit, { by: by.by }) : T.note);
  };
  grid.addEventListener('click', (e) => {
    const id = (e.target as Element).closest<HTMLElement>('[data-env]')?.dataset.env;
    const s = scene().settings;
    if (id === undefined || id === s.environment) return;
    if (id) send({ environment: id, background: 'environment' });
    else send({ environment: '', ...(s.background === 'environment' ? { background: 'display' as const } : {}) });
  });
  void call<{ environments: Environment[] }>('GET', '/api/environments').then(({ environments }) => {
    known = environments;
    for (const e of environments) {
      const b = card(e.id, e.name, `${e.name} · ${T.kinds[e.kind] ?? e.kind}`);
      const pic = q(b, '.ui-env-pic');
      void bytes(`/api/environments/${encodeURIComponent(e.id)}/picture`).then((data) => { pic.style.backgroundImage = `url("${URL.createObjectURL(new Blob([data], { type: 'image/jpeg' }))}")`; }, () => undefined);
      cards.push(b);
      grid.append(b);
    }
    paint(scene().settings);
  }, () => undefined);
  return { node: section.node, paint };
}

export function floorPane(): Pane {
  const T = SC.floor;
  const section = panelSection({ title: T.title, keep: 'scene.floor' });
  const kinds = (['none', 'plain', 'checker', 'material'] as const).map((value) => ({ value, label: T.kinds[value] ?? value }));
  const kind = selectField<string>({ label: T.kind, value: 'none', options: kinds, onChange: (v) => {
    if (v === 'material') { openMaterials('floor'); kind.set(kindOf(scene().settings)); return; }
    send({ floor: v });
  } });
  const kindOf = (s: SceneSettings): string => (s.floor.includes('/') ? 'material' : s.floor);
  const choose = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${icon('material')}<span data-no-i18n></span></button>`);
  choose.addEventListener('click', () => openMaterials('floor'));
  const first = colourField({ label: T.colour, value: '#8a8d91', onInput: (v) => show({ floor_colour: v }), onChange: (v) => send({ floor_colour: v.toUpperCase() }) });
  const second = colourField({ label: T.second, value: '#3c3f44', onInput: (v) => show({ floor_second: v }), onChange: (v) => send({ floor_second: v.toUpperCase() }) });
  const gloss = sliderField({ label: T.gloss, min: 0, max: 100, value: 30, first: 30, unit: '%', onInput: (v) => show({ floor_gloss: v }), onChange: (v) => send({ floor_gloss: v }) });
  const size = sliderField({ label: T.size, min: 1, max: 60, step: 0.5, typeMin: 0.5, typeMax: 1000, value: 8, first: 8, unit: T.studs, onInput: (v) => show({ floor_size: v * STUD }), onChange: (v) => send({ floor_size: v * STUD }) });
  size.node.classList.add('ui-in-studs');
  const rows = { choose: panelRow(T.material, choose), first: panelRow(T.colour, first), second: panelRow(T.second, second), size: panelRow(T.size, size), gloss: panelRow(T.gloss, gloss, { note: T.glossNote }) };
  section.body.append(panelRow(T.kind, kind).node, ...Object.values(rows).map((r) => r.node));
  return {
    node: section.node,
    paint(s) {
      const now = kindOf(s);
      kind.set(now);
      setText(q(choose, 'span:last-child'), now === 'material' ? nameOf(s.floor) : '');
      first.set(s.floor_colour);
      second.set(s.floor_second);
      gloss.set(s.floor_gloss);
      size.set(s.floor_size / STUD);
      setHidden(rows.choose.node, now !== 'material');
      setHidden(rows.first.node, now !== 'plain' && now !== 'checker');
      setHidden(rows.second.node, now !== 'checker');
      setHidden(rows.size.node, now !== 'checker' && now !== 'material');
      setHidden(rows.gloss.node, now !== 'plain' && now !== 'checker');
    },
  };
}

export function glowPane(): Pane {
  const T = SC.glow;
  const section = panelSection({ title: T.title, keep: 'scene.glow', open: false });
  const field = (label: string, key: 'glow' | 'halo' | 'halo_size' | 'glow_light', min: number, first: number) =>
    sliderField({ label, min, max: 300, typeMin: min, typeMax: 400, step: 5, value: first, first, unit: '%', onInput: (v) => show({ [key]: v }), onChange: (v) => send({ [key]: v }) });
  const all = { glow: field(T.strength, 'glow', 0, 100), halo: field(T.halo, 'halo', 0, 100), halo_size: field(T.reach, 'halo_size', 25, 100), glow_light: field(T.light, 'glow_light', 0, 0) };
  section.body.append(panelRow(T.strength, all.glow).node, panelRow(T.halo, all.halo).node, panelRow(T.reach, all.halo_size).node, panelRow(T.light, all.glow_light, { note: T.lightNote }).node);
  return {
    node: section.node,
    paint(s) { for (const key of ['glow', 'halo', 'halo_size', 'glow_light'] as const) all[key].set(s[key]); },
  };
}
