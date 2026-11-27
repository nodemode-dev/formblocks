import { setAttr, setClass } from '../dom';
import { finishOf } from './colour-model';
import { WORDS } from './strings';
import type { Colour } from './types';
import './swatch.css';

export function cssColour(colour: Colour): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(colour.value);
  if (!m || !m[1]) return '';
  const n = parseInt(m[1], 16);
  const a = Math.round((colour.alpha / 255) * 100) / 100;
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${a})`;
}

export function describe(colour: Colour): string {
  return WORDS.colours.info(colour.label, colour.code, colour.value, WORDS.colours.finish(finishOf(colour)));
}

export function createSwatch(): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'cp-swatch';
  btn.tabIndex = -1;
  btn.innerHTML = '<span class="cp-chip"></span>';
  return btn;
}

export function fillSwatch(btn: HTMLElement, colour: Colour, current: boolean): void {
  const chip = btn.firstElementChild as HTMLElement;
  const value = cssColour(colour);
  if (chip.style.getPropertyValue('--cp-c') !== value) chip.style.setProperty('--cp-c', value);
  const code = String(colour.code);
  if (btn.dataset.code !== code) btn.dataset.code = code;
  if (btn.dataset.group !== colour.group) btn.dataset.group = colour.group;
  setClass(btn, 'is-see-through', colour.alpha < 255);
  setClass(btn, 'is-current', current);
  setAttr(btn, 'aria-pressed', current ? 'true' : 'false');
  setAttr(btn, 'aria-label', WORDS.colours.choose(colour.label, colour.code));
  setAttr(btn, 'title', describe(colour));
}
