import type { Placement, StepInfo } from '../io/api';
import { askPart, colourOf, partInfo } from '../io/lookup';
import { docStore } from './doc-store';
import { el, q, setAttr, setClass, setHidden, setHtml, setText, setTitle } from './dom';
import { icon } from './icons';
import { RowScroller } from './parts-list-scroller';
import { runCommand } from './run';
import { tabHost } from './tabs';
import { S, fill, plural } from './strings';

const T = S.stepsTab;

type Row = { kind: 'step'; key: string; step: StepInfo } | { kind: 'part'; key: string; p: Placement };

const STEP = [
  '<div class="ui-steps-row" role="treeitem">',
  '<button class="ui-tree-twist" type="button" tabindex="-1"></button>',
  '<span class="ui-steps-num"></span><span class="ui-steps-name"></span><span class="ui-steps-count"></span>',
  '<button class="ui-tree-eye" type="button" tabindex="-1"></button>',
  `<button class="ui-tree-eye ui-steps-del" type="button" tabindex="-1">${icon('delete')}</button>`,
  '</div>',
].join('');
const PART = `<div class="ui-steps-part" role="treeitem"><span class="ui-tree-swatch"></span><span class="ui-tree-name"></span><span class="ui-tree-num"></span></div>`;

const open = new Set<number>();

function partName(p: Placement): string {
  if (p.use) return docStore.byName(p.part)?.title || p.part;
  const info = partInfo(p.part);
  if (info === undefined) void askPart(p.part);
  return info?.description || p.part.replace(/\.dat$/i, '');
}

tabHost('steps', (host) => {
  host.innerHTML = [
    '<div class="ui-steps">',
    '<div class="ui-tree-filter">',
    `<input class="ui-input" type="search" placeholder="${T.filter}" aria-label="${T.filter}" spellcheck="false" autocomplete="off">`,
    '</div>',
    `<div class="ui-steps-list ui-vlist" role="tree" tabindex="0" aria-label="${T.label}"></div>`,
    '</div>',
  ].join('');
  const input = q<HTMLInputElement>(host, 'input');
  const list = q(host, '.ui-steps-list');
  let words: string[] = [];

  const rows = (): Row[] => {
    const out: Row[] = [];
    for (const step of docStore.editing()?.steps ?? []) {
      const parts = step.placements.map((id) => docStore.placements.get(id)).filter((p): p is Placement => !!p);
      const hits = words.length ? parts.filter((p) => { const hay = `${p.id} ${p.part} ${partName(p)} ${colourOf(p.colour)?.label ?? ''}`.toLowerCase(); return words.every((w) => hay.includes(w)); }) : parts;
      if (words.length && !hits.length) continue;
      out.push({ kind: 'step', key: `s${step.number}`, step });
      if (open.has(step.number) || words.length) for (const p of hits) out.push({ kind: 'part', key: `s${step.number}/${p.id}`, p });
    }
    return out;
  };

  const fold = (r: Row, on?: boolean): void => {
    if (r.kind !== 'step') return;
    const n = r.step.number;
    const now = open.has(n);
    if (on === now) return;
    if (now) open.delete(n);
    else open.add(n);
    paint();
  };

  const act = (r: Row, e: Pick<MouseEvent, 'shiftKey'>): void => {
    if (r.kind === 'part') { void runCommand(e.shiftKey ? 'select.add' : 'select.set', { ids: [r.p.id] }); return; }
    if (r.step.number !== docStore.state.step) void runCommand('step.goto', { index: r.step.number });
  };

  const update = (node: HTMLElement, r: Row): void => {
    const s = docStore.state;
    if (r.kind === 'part') {
      const p = r.p;
      const value = colourOf(p.colour)?.value ?? '';
      const sw = q(node, '.ui-tree-swatch');
      if (sw.dataset.value !== value) { sw.dataset.value = value; sw.style.background = value; }
      setText(q(node, '.ui-tree-name'), partName(p));
      setText(q(node, '.ui-tree-num'), p.use ? S.tree.use : p.part.replace(/\.dat$/i, ''));
      setClass(node, 'is-selected', docStore.isSelected(p.id));
      setClass(node, 'is-hidden', p.hidden);
      setAttr(node, 'aria-level', '2');
      return;
    }
    const st = r.step;
    const parts = st.placements.map((id) => docStore.placements.get(id)).filter((p): p is Placement => !!p);
    const allHidden = parts.length > 0 && parts.every((p) => p.hidden);
    setText(q(node, '.ui-steps-num'), String(st.number));
    setText(q(node, '.ui-steps-name'), st.name || fill(T.step, { n: st.number }));
    setText(q(node, '.ui-steps-count'), parts.length ? plural(parts.length, S.status.part, S.status.parts) : T.emptyStep);
    setClass(node, 'is-current', st.number === s.step);
    setClass(node, 'is-later', st.number > s.step);
    setClass(node, 'is-hidden', allHidden);
    setAttr(node, 'aria-level', '1');
    const twist = q(node, '.ui-tree-twist');
    const on = open.has(st.number) || words.length > 0;
    setHtml(twist, parts.length ? icon(on ? 'chevronDown' : 'chevronRight') : '', parts.length ? String(on) : 'none');
    setAttr(twist, 'aria-label', on ? S.tree.collapse : S.tree.expand);
    if (parts.length) setAttr(node, 'aria-expanded', String(on));
    else node.removeAttribute('aria-expanded');
    const eye = q<HTMLButtonElement>(node, '.ui-tree-eye:not(.ui-steps-del)');
    setHidden(eye, parts.length === 0);
    setHtml(eye, icon(allHidden ? 'eyeOff' : 'eye'), allHidden ? 'off' : 'on');
    setTitle(eye, allHidden ? T.showStep : T.hideStep);
    setAttr(eye, 'aria-label', allHidden ? T.showStep : T.hideStep);
    const del = q(node, '.ui-steps-del');
    setTitle(del, T.del);
    setAttr(del, 'aria-label', T.del);
    setTitle(node, T.rowHint);
  };

  const scroller = new RowScroller<Row>(list, {
    rowVar: '--tree-row-h',
    idPrefix: 'ui-steps-row',
    key: (r) => r.key,
    kind: (r) => r.kind,
    create: (r) => el(r.kind === 'step' ? STEP : PART),
    update,
    activate: (r, _i, e) => act(r, e),
    side: (r, _i, dir) => fold(r, dir === 'in'),
  });

  const paint = (): void => scroller.setItems(rows());

  list.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const node = target.closest<HTMLElement>('.ui-steps-row, .ui-steps-part');
    const key = node?.dataset.key;
    if (!node || !key) return;
    if (node.classList.contains('ui-steps-part')) {
      const id = key.split('/')[1] ?? '';
      void runCommand(e.shiftKey ? 'select.add' : 'select.set', { ids: [id] });
      return;
    }
    const n = Number(key.slice(1));
    const step = docStore.editing()?.steps.find((st) => st.number === n);
    if (!step) return;
    if (target.closest('.ui-tree-twist')) { if (open.has(n)) open.delete(n); else open.add(n); paint(); return; }
    if (target.closest('.ui-steps-del')) { void runCommand('step.delete', { step: n }); return; }
    if (target.closest('.ui-tree-eye')) {
      const parts = step.placements.map((id) => docStore.placements.get(id)).filter((p): p is Placement => !!p);
      const allHidden = parts.every((p) => p.hidden);
      void runCommand(allHidden ? 'part.show' : 'part.hide', { ids: step.placements });
      return;
    }
    if (n !== docStore.state.step) void runCommand('step.goto', { index: n });
  });
  list.addEventListener('dblclick', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.ui-steps-row');
    const n = Number(node?.dataset.key?.slice(1));
    const step = docStore.editing()?.steps.find((st) => st.number === n);
    if (!node || !step) return;
    const name = q(node, '.ui-steps-name');
    const field = el<HTMLInputElement>(`<input class="ui-input ui-steps-rename" type="text" maxlength="200" aria-label="${T.rename}" spellcheck="false">`);
    field.value = step.name ?? '';
    name.replaceWith(field);
    field.focus();
    field.select();
    let done = false;
    const finish = (save: boolean): void => {
      if (done) return;
      done = true;
      field.replaceWith(name);
      if (save && field.value.trim() !== (step.name ?? '')) void runCommand('step.rename', { step: n, name: field.value.trim() });
    };
    field.addEventListener('keydown', (k) => {
      k.stopPropagation();
      if (k.key === 'Enter') finish(true);
      if (k.key === 'Escape') finish(false);
    });
    field.addEventListener('blur', () => finish(true));
  });
  input.addEventListener('input', () => { words = input.value.toLowerCase().split(/\s+/).filter(Boolean); paint(); });
  scroller.leadFrom(input);
  docStore.onChange(paint);
  paint();
});
