import type { Placement } from '../io/api';
import { askPart, colourOf, colourTable, onColours, partInfo } from '../io/lookup';
import { docStore } from './doc-store';
import { q, setDisabled, setHidden, setText, setTitle } from './dom';
import { glowOf, inkOf, setGlow, setInk } from './glow';
import { icon } from './icons';
import { MT } from './material-strings';
import { openMaterials } from './materials';
import { nameOf } from './materials/library';
import { sharedMaterial } from './materials/put';
import { notice } from './notice';
import { sliderField } from './panel-parts';
import { runCommand } from './run';
import { onPivotShown, pivotShown, setPivotAt } from './placing';
import { onShellMounted } from './shell';
import { P } from './panel-strings';
import { S, fill, plural } from './strings';
import { TL } from './tool-strings';
import { UX } from './ux-strings';
import { WORDS } from './palette/strings';

const T = { ...S.details, ...P.details };
const AXES = ['x', 'y', 'z'] as const;
const LIMIT = 1_000_000;
const TURN_LIMIT = 360;

const round = (v: number, d = 2): number => Math.round(v * 10 ** d) / 10 ** d + 0;

const DEG = 180 / Math.PI;

function exactAngles(m: number[]): number[] {
  const [a = 1, b = 0, c = 0, , e = 1, f = 0, , h = 0, i = 1] = m;
  const y = Math.asin(Math.max(-1, Math.min(1, c)));
  let x: number;
  let z: number;
  if (Math.abs(c) < 0.9999) { x = Math.atan2(-f, i); z = Math.atan2(-b, a); }
  else { x = Math.atan2(h, e); z = 0; }
  return [x * DEG, y * DEG, z * DEG];
}

export function anglesOf(m: number[]): number[] {
  return exactAngles(m).map((v) => round(v, 1));
}

function matrixOf(deg: number[]): number[] {
  const [x = 0, y = 0, z = 0] = deg.map((v) => v / DEG);
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(x), Math.cos(x), Math.sin(y), Math.cos(y), Math.sin(z), Math.cos(z)];
  return [cy * cz, -cy * sz, sy, cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy, sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy];
}

const det = (m: number[]): number => {
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0, i = 0] = m;
  return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
};

const pureTurn = (m: number[]): boolean => {
  if (Math.abs(det(m) - 1) > 1e-3) return false;
  for (let r = 0; r < 3; r++) {
    const len = Math.hypot(m[r * 3] ?? 0, m[r * 3 + 1] ?? 0, m[r * 3 + 2] ?? 0);
    if (Math.abs(len - 1) > 1e-3) return false;
  }
  return true;
};

export function turnBetween(from: number[], to: number[]): { axis: number[]; angle: number } | null {
  const m = (r: number, c: number): number => {
    let s = 0;
    for (let k = 0; k < 3; k++) s += (to[r * 3 + k] ?? 0) * (from[c * 3 + k] ?? 0);
    return s;
  };
  const [a, b, c, d, e, f, g, h, i] = [m(0, 0), m(0, 1), m(0, 2), m(1, 0), m(1, 1), m(1, 2), m(2, 0), m(2, 1), m(2, 2)];
  const tr = a + e + i;
  let q: number[];
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; q = [s / 4, (h - f) / s, (c - g) / s, (d - b) / s]; }
  else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [(h - f) / s, s / 4, (b + d) / s, (c + g) / s]; }
  else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(c - g) / s, (b + d) / s, s / 4, (f + h) / s]; }
  else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(d - b) / s, (c + g) / s, (f + h) / s, s / 4]; }
  const [w = 1, x = 0, y = 0, z = 0] = q;
  const len = Math.hypot(x, y, z);
  const angle = 2 * Math.atan2(len, w) * DEG;
  if (len < 1e-9 || Math.abs(angle) < 1e-6) return null;
  return { axis: [x / len, y / len, z / len].map((v) => round(v, 9)), angle: round(angle, 6) };
}

function heightText(y: number): string {
  const up = -y;
  if (Math.abs(up) < 0.001) return T.onGround;
  const plates = round(Math.abs(up) / 8, 2);
  const bricks = round(Math.abs(up) / 24, 2);
  return fill(up > 0 ? T.up : T.down, { plates: plural(plates, T.plate, T.plates), bricks: plural(bricks, T.brick, T.bricks) });
}

function centreOf(list: Placement[]): number[] {
  const sum = [0, 0, 0];
  for (const p of list) for (let k = 0; k < 3; k++) sum[k] = (sum[k] ?? 0) + (p.position[k] ?? 0);
  return sum.map((v) => round(v / Math.max(1, list.length)));
}

const HELP = 'ui-details-help';
type Topic = 'colour' | 'material' | 'glow' | 'ink' | 'position' | 'height' | 'turn' | 'step' | 'pivot';
const ABOUT: Record<Topic, string> = { ...UX.details, glow: TL.glow.note, material: MT.note, ink: MT.glowColourNote };
const row = (topic: Topic, label: string, content: string, unit = '', cls = ''): string =>
  `<div class="ui-details-row" data-topic="${topic}" title="${ABOUT[topic]}"><span class="ui-details-label ${cls}">${label}</span>${content}<span class="ui-details-unit">${unit}</span></div>`;
const fields = (kind: string, label: string): string =>
  `<span class="ui-details-fields">${AXES.map((a) => `<label class="ui-details-field"><span>${a.toUpperCase()}</span><input class="ui-input" type="number" step="any" data-${kind}="${a}" aria-label="${fill(label, { axis: a.toUpperCase() })}" aria-describedby="${HELP}"></label>`).join('')}</span>`;

const VIEW = `<div class="ui-details-box">
<p class="ui-details-empty">${UX.details.none}</p>
<div class="ui-details-body">
${row('colour', T.colour, `<span class="ui-details-colour"><span class="ui-tree-swatch"></span><select class="ui-input ui-details-pick" aria-label="${T.pickColour}"><option class="ui-details-mixed" value="" disabled></option></select></span>`)}
${row('material', MT.label, `<span class="ui-details-made"><button type="button" class="ui-btn" data-made="choose" aria-label="${MT.choose}">${icon('material')}<span data-no-i18n></span></button><button type="button" class="ui-btn" data-made="off" title="${MT.offHint}">${MT.off}</button></span>`)}
${row('glow', TL.glow.label, '<span class="ui-details-glow"></span>')}
${row('ink', MT.glowColour, `<span class="ui-details-ink"><input type="color" aria-label="${MT.glowColour}"><button type="button" class="ui-btn">${MT.ownColour}</button></span>`)}
${row('position', '', fields('axis', T.axis), 'LDU', 'ui-details-pos-label')}
${row('height', T.height, '<span class="ui-details-height"></span>')}
${row('turn', T.rotation, `<span class="ui-details-turn">${fields('turn', T.turnAxis)}<span class="ui-details-rot"></span></span>`, '°')}
${row('step', T.step, '<span class="ui-details-step"></span>')}
${row('pivot', T.pivot, fields('pivot', T.pivotAxis), 'LDU')}
</div>
<p class="ui-details-help" id="${HELP}">${UX.details.position}</p>
</div>`;

onShellMounted(({ hosts }) => {
  const box = hosts.details;
  box.innerHTML = VIEW;
  hosts.summaries.details.innerHTML = '<span class="ui-sec-sum-text"></span><span class="ui-sec-sum-id"></span>';
  const title = q(hosts.summaries.details, '.ui-sec-sum-text');
  const idText = q(hosts.summaries.details, '.ui-sec-sum-id');
  const empty = q(box, '.ui-details-empty');
  const body = q(box, '.ui-details-body');
  const swatch = q(box, '.ui-details-colour .ui-tree-swatch');
  const pick = q<HTMLSelectElement>(box, '.ui-details-pick');
  const mixed = q<HTMLOptionElement>(pick, '.ui-details-mixed');
  const posLabel = q(box, '.ui-details-pos-label');
  const inputs = AXES.map((a) => q<HTMLInputElement>(box, `input[data-axis="${a}"]`));
  const height = q(box, '.ui-details-height');
  const turnFields = q(box, '.ui-details-turn .ui-details-fields');
  const turnInputs = AXES.map((a) => q<HTMLInputElement>(box, `input[data-turn="${a}"]`));
  const rot = q(box, '.ui-details-rot');
  const step = q(box, '.ui-details-step');
  const pivotInputs = AXES.map((a) => q<HTMLInputElement>(box, `input[data-pivot="${a}"]`));
  const help = q(box, '.ui-details-help');
  const explain = (e: Event): void => {
    const topic = (e.target as HTMLElement).closest<HTMLElement>('.ui-details-row')?.dataset.topic as Topic | undefined;
    if (topic) setText(help, ABOUT[topic]);
  };
  const glow = sliderField({
    label: TL.glow.label, min: 0, max: 100, step: 5, value: 0, unit: '%', first: 0,
    onChange: (level) => {
      const ids = docStore.state.selection.slice();
      if (ids.length) void setGlow(ids, level).then((done) => { if (!done) paint(); });
    },
  });
  const slide = q(glow.node, 'input[type="range"]');
  slide.addEventListener('pointerup', () => slide.blur());
  q(box, '.ui-details-glow').append(glow.node);
  const made = q(box, '[data-made="choose"] > span:last-child');
  const plain = q<HTMLButtonElement>(box, '[data-made="off"]');
  q(box, '[data-made="choose"]').addEventListener('click', () => openMaterials('parts'));
  plain.addEventListener('click', () => { const ids = docStore.state.selection.slice(); if (ids.length) void runCommand('material.clear', { ids }); });
  const inkField = q<HTMLInputElement>(box, '.ui-details-ink > input');
  const ownInk = q<HTMLButtonElement>(box, '.ui-details-ink > .ui-btn');
  inkField.addEventListener('change', () => { void setInk(selection(), inkField.value.toUpperCase()); });
  ownInk.addEventListener('click', () => { void setInk(selection(), 'own'); });
  body.addEventListener('pointerover', explain);
  body.addEventListener('focusin', explain);
  let shownPivot: number[] | null = null;
  let shownAt: number[] = [0, 0, 0];
  let shownTurn: number[] | null = null;
  let turnAngles: number[] = [0, 0, 0];
  let listed = 0;

  const fillColours = (): void => {
    void colourTable().then((t) => {
      const chosen = t.colours.filter((c) => c.swatch);
      if (listed === chosen.length) return;
      listed = chosen.length;
      const groups = new Map<string, HTMLOptGroupElement>();
      for (const c of chosen) {
        let g = groups.get(c.group);
        if (!g) { g = document.createElement('optgroup'); g.label = WORDS.colours.groups[c.group] ?? c.group; groups.set(c.group, g); }
        const o = document.createElement('option');
        o.value = String(c.code);
        o.textContent = `${c.label} (${c.code})`;
        g.append(o);
      }
      pick.append(...groups.values());
      paint();
    }, () => undefined);
  };

  const selection = (): Placement[] => docStore.state.selection.map((id) => docStore.placements.get(id)).filter((p): p is Placement => !!p);

  const paint = (): void => {
    const list = selection();
    setHidden(empty, list.length > 0);
    setHidden(body, list.length === 0);
    setHidden(help, list.length === 0);
    if (!list.length) { setText(title, ''); setTitle(title, ''); setText(idText, ''); setTitle(idText, ''); return; }
    const one = list.length === 1 ? list[0] : undefined;
    if (one) {
      const info = one.use ? undefined : partInfo(one.part);
      if (!one.use && info === undefined) void askPart(one.part).then(paint);
      const name = one.use ? (docStore.byName(one.part)?.title || one.part) : (info?.description || one.part.replace(/\.dat$/i, ''));
      setText(title, name);
      setTitle(title, name);
      const idWords = `${one.id} · ${one.use ? S.tree.use : one.part.replace(/\.dat$/i, '')}`;
      setText(idText, idWords);
      setTitle(idText, idWords);
    } else {
      setText(title, plural(list.length, S.status.part, S.status.parts));
      setTitle(title, '');
      setText(idText, '');
      setTitle(idText, '');
    }
    const codes = new Set(list.map((p) => p.colour));
    const code = codes.size === 1 ? list[0]?.colour : undefined;
    const colour = code === undefined ? undefined : colourOf(code);
    const value = colour?.value ?? '';
    if (swatch.dataset.value !== value) { swatch.dataset.value = value; swatch.style.background = value; }
    const named = code === undefined ? plural(codes.size, S.status.colour, S.status.colours) : `${colour?.label ?? T.unknownColour} (${code})`;
    const listedCode = code !== undefined && colour?.swatch ? String(code) : '';
    setText(mixed, named);
    setTitle(pick, `${named} · ${T.pickColour}`);
    const want = listedCode && pick.querySelector(`option[value="${listedCode}"]`) ? listedCode : '';
    if (pick.value !== want) pick.value = want;
    const shine = glowOf(list);
    if (glow.value() !== shine) glow.set(shine);
    const surface = sharedMaterial(list);
    setText(made, surface ? nameOf(surface.id) : surface === null ? MT.none : MT.several);
    setDisabled(plain, surface === null);
    const ink = inkOf(list);
    const well = (ink || (colour?.value ?? '#808080')).slice(0, 7).toLowerCase();
    if (inkField.value !== well && document.activeElement !== inkField) inkField.value = well;
    setDisabled(inkField, !shine);
    setDisabled(ownInk, !ink);
    shownAt = one ? one.position.map((v) => round(v)) : centreOf(list);
    setText(posLabel, one ? T.position : T.centre);
    inputs.forEach((input, k) => {
      if (document.activeElement === input) return;
      const v = String(shownAt[k] ?? 0);
      if (input.value !== v) input.value = v;
    });
    setText(height, heightText(shownAt[1] ?? 0));
    const turns = new Set(list.map((p) => p.rotation.map((v) => Math.round(v * 1e4) / 1e4).join(' ')));
    const turned = turns.size === 1 ? list[0] : undefined;
    const typable = turned && pureTurn(turned.rotation) ? turned.rotation : null;
    shownTurn = typable;
    turnAngles = typable ? exactAngles(typable) : [0, 0, 0];
    const angles = turned ? anglesOf(turned.rotation) : [];
    setHidden(turnFields, !typable);
    setHidden(rot, !!typable);
    setText(rot, !turned ? T.several : typable ? '' : T.mirrored);
    setTitle(rot, !turned ? T.several : typable ? '' : T.mirrored);
    turnInputs.forEach((input, k) => {
      if (document.activeElement === input) return;
      const v = String(angles[k] ?? 0);
      if (input.value !== v) input.value = v;
    });
    const kept = pivotShown();
    shownPivot = kept ? kept.about.map((v) => round(v, 3)) : null;
    pivotInputs.forEach((input, k) => {
      if (input.disabled !== !shownPivot) input.disabled = !shownPivot;
      if (document.activeElement === input) return;
      const v = shownPivot ? String(shownPivot[k] ?? 0) : '';
      if (input.value !== v) input.value = v;
    });
    const steps = new Set(list.map((p) => p.step ?? 1));
    setText(step, steps.size === 1 ? String(list[0]?.step ?? 1) : Array.from(steps).sort((a, b) => a - b).join(', '));
  };

  const commit = (): void => {
    const list = selection();
    if (!list.length) return;
    const next = inputs.map((input, k) => (input.value.trim() === '' ? (shownAt[k] ?? 0) : Number(input.value)));
    if (next.some((v) => !Number.isFinite(v) || Math.abs(v) > LIMIT)) { notice(T.tooFar, 'error'); paint(); return; }
    if (next.every((v, k) => Math.abs(v - (shownAt[k] ?? 0)) < 1e-9)) return;
    const one = list.length === 1 ? list[0] : undefined;
    if (one) void runCommand('part.set_transform', { id: one.id, position: next });
    else void runCommand('part.move', { ids: list.map((p) => p.id), delta: next.map((v, k) => round(v - (shownAt[k] ?? 0), 4)) });
  };

  const commitTurn = (): void => {
    const list = selection();
    const from = shownTurn;
    if (!list.length || !from) return;
    const shown = anglesOf(from);
    const typed = turnInputs.map((input, k) => (input.value.trim() === '' ? (shown[k] ?? 0) : Number(input.value)));
    if (typed.some((v) => !Number.isFinite(v) || Math.abs(v) > TURN_LIMIT)) { notice(T.badTurn, 'error'); paint(); return; }
    if (typed.every((v, k) => Math.abs(v - (shown[k] ?? 0)) < 1e-9)) return;
    const want = typed.map((v, k) => (Math.abs(v - (shown[k] ?? 0)) < 1e-9 ? (turnAngles[k] ?? 0) : v));
    const turn = turnBetween(from, matrixOf(want));
    if (!turn) { paint(); return; }
    const one = list.length === 1 ? list[0] : undefined;
    const params: Record<string, unknown> = { ids: list.map((p) => p.id), axis_vector: turn.axis, angle: turn.angle };
    if (one) params.about = one.position;
    void runCommand('part.rotate', params).then((done) => { if (!done) paint(); });
  };

  const commitPivot = (): void => {
    const from = shownPivot;
    if (!from) return;
    const next = pivotInputs.map((input, k) => (input.value.trim() === '' ? (from[k] ?? 0) : Number(input.value)));
    if (next.some((v) => !Number.isFinite(v) || Math.abs(v) > LIMIT)) { notice(T.tooFar, 'error'); paint(); return; }
    if (next.every((v, k) => Math.abs(v - (from[k] ?? 0)) < 1e-9)) return;
    if (!setPivotAt(next)) paint();
  };

  const recolour = (): void => {
    const list = selection();
    const code = Number(pick.value);
    if (!list.length || pick.value === '' || !Number.isInteger(code)) return;
    if (list.every((p) => p.colour === code)) return;
    void runCommand('part.recolour', { ids: list.map((p) => p.id), colour: code }).then((done) => { if (!done) paint(); });
  };

  const fieldKeys = (input: HTMLInputElement, done: () => void): void => {
    let sent = true;
    const send = (): void => { if (sent) return; sent = true; done(); };
    input.addEventListener('input', () => { sent = false; });
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { input.blur(); send(); }
      if (e.key === 'Escape') { sent = true; input.blur(); paint(); }
    });
    input.addEventListener('change', send);
  };
  for (const input of inputs) fieldKeys(input, commit);
  for (const input of turnInputs) fieldKeys(input, commitTurn);
  for (const input of pivotInputs) fieldKeys(input, commitPivot);
  pick.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Tab' || e.altKey) return;
    if (e.key === 'Escape') { paint(); pick.blur(); return; }
    e.preventDefault();
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      try { pick.showPicker(); } catch { pick.focus(); }
    }
  });
  pick.addEventListener('pointerdown', fillColours);
  pick.addEventListener('focus', fillColours);
  pick.addEventListener('change', recolour);
  docStore.onChange(paint);
  onPivotShown(paint);
  onColours(() => { fillColours(); paint(); });
  fillColours();
  paint();
});
