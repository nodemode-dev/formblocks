import type { Placement } from '../io/api';
import { askPart, colourOf, onColours, partInfo } from '../io/lookup';
import { docStore } from './doc-store';
import { q, setHidden, setText, setTitle } from './dom';
import { notice } from './notice';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { S, fill, plural } from './strings';

const T = S.details;
const AXES = ['x', 'y', 'z'] as const;
const LIMIT = 1_000_000;

const round = (v: number, d = 2): number => Math.round(v * 10 ** d) / 10 ** d + 0;

export function anglesOf(m: number[]): number[] {
  const [a = 1, b = 0, c = 0, , e = 1, f = 0, , h = 0, i = 1] = m;
  const deg = 180 / Math.PI;
  const y = Math.asin(Math.max(-1, Math.min(1, c)));
  let x: number;
  let z: number;
  if (Math.abs(c) < 0.9999) { x = Math.atan2(-f, i); z = Math.atan2(-b, a); }
  else { x = Math.atan2(h, e); z = 0; }
  return [x, y, z].map((v) => round(v * deg, 1));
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

const VIEW = `<div class="ui-details-box">
<div class="ui-details-head"><span class="ui-details-id"></span></div>
<p class="ui-note ui-details-empty"></p>
<div class="ui-details-body">
<div class="ui-details-row"><span class="ui-details-label">${T.colour}</span><span class="ui-details-colour"><span class="ui-tree-swatch"></span><span class="ui-details-colour-name"></span></span></div>
<div class="ui-details-row"><span class="ui-details-label ui-details-pos-label"></span><span class="ui-details-fields">${AXES.map((a) => `<label class="ui-details-field"><span>${a.toUpperCase()}</span><input class="ui-input" type="number" step="any" data-axis="${a}" aria-label="${fill(T.axis, { axis: a.toUpperCase() })}"></label>`).join('')}</span></div>
<div class="ui-details-row"><span class="ui-details-label">${T.height}</span><span class="ui-details-height"></span></div>
<div class="ui-details-row"><span class="ui-details-label">${T.rotation}</span><span class="ui-details-rot"></span></div>
<div class="ui-details-row"><span class="ui-details-label">${T.step}</span><span class="ui-details-step"></span></div>
</div>
</div>`;

onShellMounted(({ hosts }) => {
  const box = hosts.details;
  box.innerHTML = VIEW;
  hosts.summaries.details.innerHTML = '<span class="ui-sec-sum-text"></span>';
  const title = q(hosts.summaries.details, '.ui-sec-sum-text');
  const idText = q(box, '.ui-details-id');
  const empty = q(box, '.ui-details-empty');
  const body = q(box, '.ui-details-body');
  const swatch = q(box, '.ui-details-colour .ui-tree-swatch');
  const colourName = q(box, '.ui-details-colour-name');
  const posLabel = q(box, '.ui-details-pos-label');
  const inputs = AXES.map((a) => q<HTMLInputElement>(box, `input[data-axis="${a}"]`));
  const height = q(box, '.ui-details-height');
  const rot = q(box, '.ui-details-rot');
  const step = q(box, '.ui-details-step');
  let shownAt: number[] = [0, 0, 0];

  const selection = (): Placement[] => docStore.state.selection.map((id) => docStore.placements.get(id)).filter((p): p is Placement => !!p);

  const paint = (): void => {
    const list = selection();
    setHidden(empty, list.length > 0);
    setHidden(body, list.length === 0);
    setText(empty, T.none);
    if (!list.length) { setText(title, ''); setTitle(title, ''); setText(idText, ''); return; }
    const one = list.length === 1 ? list[0] : undefined;
    if (one) {
      const info = one.use ? undefined : partInfo(one.part);
      if (!one.use && info === undefined) void askPart(one.part).then(paint);
      const name = one.use ? (docStore.byName(one.part)?.title || one.part) : (info?.description || one.part.replace(/\.dat$/i, ''));
      setText(title, name);
      setTitle(title, name);
      setText(idText, `${one.id} · ${one.use ? S.tree.use : one.part.replace(/\.dat$/i, '')}`);
    } else {
      setText(title, plural(list.length, S.status.part, S.status.parts));
      setText(idText, '');
    }
    const codes = new Set(list.map((p) => p.colour));
    const code = codes.size === 1 ? list[0]?.colour : undefined;
    const colour = code === undefined ? undefined : colourOf(code);
    const value = colour?.value ?? '';
    if (swatch.dataset.value !== value) { swatch.dataset.value = value; swatch.style.background = value; }
    setText(colourName, code === undefined ? plural(codes.size, S.status.colour, S.status.colours) : `${colour?.label ?? T.unknownColour} (${code})`);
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
    const angles = turned ? anglesOf(turned.rotation) : [];
    setText(rot, turned ? fill(T.angles, { x: angles[0] ?? 0, y: angles[1] ?? 0, z: angles[2] ?? 0 }) : T.several);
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

  for (const input of inputs) {
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { commit(); input.blur(); }
      if (e.key === 'Escape') { input.blur(); paint(); }
    });
    input.addEventListener('change', commit);
  }
  docStore.onChange(paint);
  onColours(paint);
  paint();
});
