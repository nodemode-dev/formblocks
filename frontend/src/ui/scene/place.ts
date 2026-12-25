import type { ScenePlace } from '../../view/scene-objects';
import { onCameraMove } from '../../view/click-hub';
import { cameraLink } from '../../view/camera-link';
import { el, escapeHtml, q, setAttr, setHidden } from '../dom';
import { panelRow, sliderField } from '../panel-parts';
import { SC } from '../scene-strings';
import { fill } from '../strings';

const T = SC.place;
const STUD = 20;
const FAR = 200;
const RAD = 180 / Math.PI;
const KEY_STEP = 5;

interface Round { around: number; height: number; far: number }

function roundOf(p: ScenePlace): Round {
  const [x = 0, y = 0, z = 0] = p.position.map((n, i) => n - (p.target[i] ?? 0));
  const far = Math.max(1, Math.hypot(x, y, z));
  return { around: Math.atan2(x, z) * RAD, height: Math.asin(Math.max(-1, Math.min(1, y / far))) * RAD, far };
}

function placeOf(r: Round, target: number[]): ScenePlace {
  const a = r.around / RAD;
  const h = r.height / RAD;
  const flat = Math.cos(h) * r.far;
  const off = [Math.sin(a) * flat, Math.sin(h) * r.far, Math.cos(a) * flat];
  return { position: off.map((n, i) => Math.round((n + (target[i] ?? 0)) * 100) / 100), target };
}

export interface PlaceControl { nodes: HTMLElement[]; set(place: ScenePlace, look: { distance: boolean; colour: string }): void }

/** A round pad seen from above, with height and distance: where a light or camera stands around what it points at. */
export function placeControl(o: { highest: number; onInput(place: ScenePlace): void; onChange(place: ScenePlace): void }): PlaceControl {
  const node = el(`<div class="ui-pad-box"><div class="ui-pad"><span class="ui-pad-brick"></span><span class="ui-pad-eye"></span><span class="ui-pad-front">${escapeHtml(T.front)}</span><button class="ui-pad-dot" type="button" role="slider" aria-label="${escapeHtml(T.padLabel)}" aria-valuemin="-180" aria-valuemax="180"></button></div><p class="ui-note">${escapeHtml(T.pad)}</p></div>`);
  const pad = q(node, '.ui-pad');
  const dot = q(node, '.ui-pad-dot');
  const watcher = q(node, '.ui-pad-eye');
  let now: Round = { around: 0, height: 45, far: 200 };
  let target = [0, 0, 0];
  let held: Round | null = null;

  const paint = (): void => {
    const a = now.around / RAD;
    const r = Math.min(1, (90 - now.height) / 90) * 50;
    dot.style.left = `${50 + Math.sin(a) * r}%`;
    dot.style.top = `${50 + Math.cos(a) * r}%`;
    dot.classList.toggle('is-below', now.height < 0);
    setAttr(dot, 'aria-valuenow', String(Math.round(now.around)));
    setAttr(dot, 'aria-valuetext', fill(T.padValue, { around: Math.round(now.around), height: Math.round(now.height) }));
  };
  const show = (next: Partial<Round>, done: boolean): void => {
    now = { ...now, ...next };
    paint();
    height.set(now.height);
    distance.set(now.far / STUD);
    if (done) o.onChange(placeOf(now, target));
    else o.onInput(placeOf(now, target));
  };
  const height = sliderField({ label: T.height, min: -20, max: o.highest, typeMin: -o.highest, typeMax: o.highest, step: 1, value: 45, unit: '\u00b0', onInput: (v) => { now.height = v; paint(); o.onInput(placeOf(now, target)); }, onChange: () => o.onChange(placeOf(now, target)) });
  const distance = sliderField({ label: T.distance, min: 2, max: FAR, typeMin: 0.5, typeMax: 5000, step: 0.5, value: 20, onInput: (v) => { now.far = v * STUD; o.onInput(placeOf(now, target)); }, onChange: () => o.onChange(placeOf(now, target)) });

  const at = (e: PointerEvent): Partial<Round> => {
    const b = pad.getBoundingClientRect();
    const x = (e.clientX - b.left - b.width / 2) / (b.width / 2);
    const y = (e.clientY - b.top - b.height / 2) / (b.height / 2);
    const r = Math.min(1, Math.hypot(x, y));
    return { around: r < 0.02 ? now.around : Math.atan2(x, y) * RAD, height: Math.min(o.highest, 90 - r * 90) };
  };
  pad.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    dot.focus({ preventScroll: true });
    held = { ...now };
    show(at(e), false);
  });
  pad.addEventListener('pointermove', (e) => { if (held) show(at(e), false); });
  pad.addEventListener('pointerup', (e) => {
    if (!held) return;
    held = null;
    show(at(e), true);
  });
  const undo = (): void => {
    if (!held) return;
    const was = held;
    held = null;
    show(was, true);
  };
  pad.addEventListener('pointercancel', undo);
  dot.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && held) { e.preventDefault(); e.stopPropagation(); undo(); return; }
    const turn = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const rise = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (!turn && !rise) return;
    e.preventDefault();
    e.stopPropagation();
    show({ around: ((now.around + turn * KEY_STEP + 540) % 360) - 180, height: Math.max(-o.highest, Math.min(o.highest, now.height + rise * KEY_STEP)) }, true);
  });
  const look = (): void => {
    if (!node.isConnected || node.offsetParent === null) return;
    const p = cameraLink()?.pose();
    if (!p) return;
    const a = Math.atan2((p.position[0] ?? 0) - (p.target[0] ?? 0), (p.position[2] ?? 0) - (p.target[2] ?? 0));
    watcher.style.transform = `rotate(${(-a * RAD).toFixed(1)}deg)`;
  };
  onCameraMove(look);
  const far = panelRow(T.distance, distance);
  return {
    nodes: [node, panelRow(T.height, height).node, far.node],
    set(place, { distance: ranged, colour }) {
      setHidden(far.node, !ranged);
      dot.style.setProperty('--mark-light', colour);
      if (held) return;
      target = place.target;
      now = roundOf(place);
      height.set(now.height);
      distance.set(now.far / STUD);
      paint();
      look();
    },
  };
}

export interface VectorField { node: HTMLElement; set(v: number[]): void }

export function vectorField(o: { label: string; onChange(v: number[]): void }): VectorField {
  const node = el(`<div class="ui-vec" role="group" aria-label="${escapeHtml(o.label)}">${['X', 'Y', 'Z'].map((a) => `<label class="ui-vec-one"><span aria-hidden="true">${a}</span><input class="ui-input" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(o.label)} ${a}"></label>`).join('')}</div>`);
  const fields = Array.from(node.querySelectorAll<HTMLInputElement>('input'));
  let value = [0, 0, 0];
  const text = (n: number): string => String(Math.round(n * 10) / 10);
  const paint = (): void => fields.forEach((f, i) => { if (document.activeElement !== f) f.value = text(value[i] ?? 0); });
  const settle = (i: number): void => {
    const f = fields[i] as HTMLInputElement;
    const v = Number(f.value.trim().replace(',', '.').replace('\u2212', '-'));
    if (!f.value.trim() || !Number.isFinite(v) || Math.abs(v) > 1e5 || f.value === text(value[i] ?? 0)) { f.value = text(value[i] ?? 0); return; }
    value = value.map((n, k) => (k === i ? v : n));
    o.onChange(value);
  };
  fields.forEach((f, i) => {
    f.addEventListener('focus', () => f.select());
    f.addEventListener('blur', () => settle(i));
    f.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { settle(i); f.select(); } else if (e.key === 'Escape') { f.value = text(value[i] ?? 0); f.select(); } else return;
      e.preventDefault();
      e.stopPropagation();
    });
  });
  return { node, set(v) { value = v.slice(); paint(); } };
}
