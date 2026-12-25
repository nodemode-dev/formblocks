import { el, escapeHtml, q, setAttr } from '../dom';
import type { Control } from '../panel-parts';

let serial = 0;

/** Two handles on one bar for a range of steps. */
export function rangeField(o: { first: string; last: string; onInput: (v: [number, number]) => void; onChange: (v: [number, number]) => void }): Control<[number, number]> & { setMost(n: number): void } {
  const node = el(`<div class="an-range"><span class="an-range-bar"></span><input type="range" min="1" step="1" aria-label="${escapeHtml(o.first)}"><input type="range" min="1" step="1" aria-label="${escapeHtml(o.last)}"></div>`);
  const [a, b] = Array.from(node.querySelectorAll('input')) as [HTMLInputElement, HTMLInputElement];
  let value: [number, number] = [1, 1];
  let most = 1;
  const paint = (): void => {
    if (a.value !== String(value[0])) a.value = String(value[0]);
    if (b.value !== String(value[1])) b.value = String(value[1]);
    const at = (v: number): number => (most > 1 ? (v - 1) / (most - 1) : 0);
    node.style.setProperty('--an-from', String(at(value[0])));
    node.style.setProperty('--an-to', String(most > 1 ? at(value[1]) : 1));
    a.style.zIndex = value[0] > most / 2 ? 'var(--z-raised)' : '';
  };
  a.addEventListener('input', () => { value = [Math.min(Number(a.value), value[1]), value[1]]; paint(); a.value = String(value[0]); o.onInput(value); });
  b.addEventListener('input', () => { value = [value[0], Math.max(Number(b.value), value[0])]; paint(); b.value = String(value[1]); o.onInput(value); });
  for (const n of [a, b]) n.addEventListener('change', () => o.onChange(value));
  return {
    node,
    value: () => value,
    set: (v) => { value = v; paint(); },
    setMost: (n) => { most = Math.max(1, n); a.max = b.max = String(most); a.disabled = b.disabled = most < 2; paint(); },
    setDisabled: (on) => { a.disabled = b.disabled = on; },
  };
}

export function textField(label: string, onChange: (text: string) => void): Control<string> {
  const node = el<HTMLInputElement>(`<input class="ui-input an-text" type="text" maxlength="80" autocomplete="off" spellcheck="false" id="an-f${++serial}" aria-label="${escapeHtml(label)}">`);
  let told = '';
  const done = (): void => {
    const next = node.value.trim();
    if (!next) { node.value = told; return; }
    if (next !== told) { told = next; onChange(next); }
  };
  node.addEventListener('change', done);
  node.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') node.blur();
    else if (e.key === 'Escape') { node.value = told; node.blur(); } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  return { node, value: () => node.value.trim(), set: (v) => { told = v; if (document.activeElement !== node && node.value !== v) node.value = v; }, setDisabled: (on) => { node.disabled = on; } };
}

export function page(): { node: HTMLElement; head: HTMLElement; icon: HTMLElement; title: HTMLElement; note: HTMLElement } {
  const node = el('<div class="an-page" hidden><header class="an-page-head"><span class="an-page-icon"></span><span class="an-page-text"><b class="an-page-title"></b><span class="an-page-note"></span></span></header></div>');
  setAttr(node, 'role', 'group');
  return { node, head: q(node, '.an-page-head'), icon: q(node, '.an-page-icon'), title: q(node, '.an-page-title'), note: q(node, '.an-page-note') };
}
