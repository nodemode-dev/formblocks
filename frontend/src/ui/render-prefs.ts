import { settings } from '../io/settings';
import { SAMPLES_MAX } from '../view/path-trace';
import { displayNow, setDisplay } from './display';
import { el } from './dom';
import type { Display } from './mounts';
import { SIDE_MAX, SIDE_MIN } from './picture-core';
import { R } from './render-strings';

type RowFn = (words: string, label: string, note: string, control: HTMLElement) => HTMLElement;
type ToggleFn = (label: string) => HTMLInputElement;
type ChoiceFn = (label: string, options: Array<[string, string]>) => HTMLSelectElement;

const P = R.prefs;

function count(label: string, min: number, max: number): HTMLInputElement {
  const input = el<HTMLInputElement>(`<input class="ui-input ui-pic-num" type="number" min="${min}" max="${max}" step="1">`);
  input.setAttribute('aria-label', label);
  return input;
}

export function realisticRows(row: RowFn, toggle: ToggleFn, choice: ChoiceFn): HTMLElement[] {
  const on = toggle(P.realistic.label);
  const quality = choice(P.quality.label, (['low', 'medium', 'high'] as const).map((q): [string, string] => [q, P.qualities[q] ?? q]));
  const width = count(R.width, SIDE_MIN, SIDE_MAX);
  const height = count(R.height, SIDE_MIN, SIDE_MAX);
  const size = el('<div class="ui-pic-size"></div>');
  size.append(width, el(`<span class="ui-pic-by">${R.by}</span>`), height);
  const samples = count(R.samples, 1, SAMPLES_MAX);
  const qualityRow = row('realistic quality ambient occlusion shadow low medium high', P.quality.label, P.quality.note, quality);
  const paint = (): void => {
    const d = displayNow();
    on.checked = d.realistic === true;
    quality.value = d.realistic_quality;
    quality.disabled = !d.realistic;
    qualityRow.classList.toggle('is-off', !d.realistic);
    for (const [input, value] of [[width, d.render_width], [height, d.render_height], [samples, d.render_samples]] as const) {
      if (document.activeElement !== input && input.value !== String(value)) input.value = String(value);
    }
  };
  const whole = (input: HTMLInputElement, min: number, max: number): number | null => {
    const n = Number(input.value);
    return Number.isInteger(n) && n >= min && n <= max ? n : null;
  };
  on.addEventListener('change', () => setDisplay({ realistic: on.checked }));
  quality.addEventListener('change', () => setDisplay({ realistic_quality: quality.value as Display['realistic_quality'] }));
  const keep = (input: HTMLInputElement, key: 'render_width' | 'render_height' | 'render_samples', min: number, max: number): void => {
    input.addEventListener('change', () => {
      const n = whole(input, min, max);
      if (n === null) { paint(); return; }
      setDisplay({ [key]: n });
    });
  };
  keep(width, 'render_width', SIDE_MIN, SIDE_MAX);
  keep(height, 'render_height', SIDE_MIN, SIDE_MAX);
  keep(samples, 'render_samples', 1, SAMPLES_MAX);
  settings.onChange(paint);
  paint();
  return [
    row('realistic render global illumination ambient occlusion shadow environment chrome metallic pearl rubber', P.realistic.label, P.realistic.note, on),
    qualityRow,
    row('render image size width height pixels path tracing', P.size.label, P.size.note, size),
    row('render image samples path tracing quality noise', P.samples.label, P.samples.note, samples),
  ];
}
