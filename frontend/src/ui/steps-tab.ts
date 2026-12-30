import type { Placement, StepInfo } from '../io/api';
import { askPart, colourOf, partInfo } from '../io/lookup';
import { commands } from './commands';
import { docStore } from './doc-store';
import { el, q, setAttr, setClass, setDisabled, setHidden, setHtml, setText, setTitle } from './dom';
import { isFrozen } from './freeze';
import { icon } from './icons';
import { notice } from './notice';
import { RowScroller } from './parts-list-scroller';
import { runCommand } from './run';
import { tabHost } from './tabs';
import { S, fill, plural } from './strings';
import { fingerButtons, onFingerButtons, onTapMode, setTapMode, tapButtonsShown, tapMode } from './tap-mode';
import { TL } from './tool-strings';
import { XT } from './extra-strings';

const T = S.stepsTab;
const B = XT.stepsTouch;

type Row = { kind: 'step'; key: string; step: StepInfo } | { kind: 'part'; key: string; p: Placement };

const STEP = [
  '<div class="ui-steps-row" role="treeitem" draggable="true">',
  '<button class="ui-tree-twist" type="button" tabindex="-1"></button>',
  '<span class="ui-steps-num"></span><span class="ui-steps-name"></span><span class="ui-steps-count"></span>',
  '<button class="ui-tree-eye" type="button" tabindex="-1"></button>',
  `<button class="ui-tree-eye ui-steps-del" type="button" tabindex="-1">${icon('delete')}</button>`,
  '</div>',
].join('');
const PART = `<div class="ui-steps-part" role="treeitem" draggable="true"><span class="ui-tree-swatch"></span><span class="ui-tree-name"></span><span class="ui-tree-num"></span></div>`;

const open = new Set<number>();

commands.add({
  id: 'step.toNew',
  title: T.toNew.title,
  summary: T.toNew.summary,
  icon: 'stepBreak',
  group: S.group.step,
  keys: 'Mod+Shift+Enter',
  run: () => { void runCommand('step.move_to_new', { ids: docStore.state.selection }); },
  enabled: () => docStore.state.selection.length > 0,
});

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
    `<div class="ui-steps-touch" role="toolbar" aria-label="${B.label}" hidden>`,
    ...([['up', 'chevronUp'], ['down', 'chevronDown'], ['add', 'add'], ['remove', 'minus']] as const).map(([k, ic]) => `<button class="ui-icon-btn" type="button" data-do="${k}" title="${B[k]}" aria-label="${B[k]}">${icon(ic)}</button>`),
    '</div>',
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

  const choose = (id: string, add: boolean): void => {
    if (isFrozen(id)) { notice(TL.freeze.say); return; }
    const tap = tapMode();
    if (tap === 'remove') { if (docStore.isSelected(id)) void runCommand('select.remove', { ids: [id] }); }
    else void runCommand(add || tap === 'add' ? 'select.add' : 'select.set', { ids: [id] });
  };

  /** With one of the finger's modes on, a step's row stands for all of its parts. */
  const chooseStep = (step: StepInfo): boolean => {
    const tap = tapMode();
    if (tap === 'set') return false;
    const ids = step.placements.filter((id) => !isFrozen(id) && docStore.isSelected(id) === (tap === 'remove'));
    if (ids.length) void runCommand(tap === 'add' ? 'select.add' : 'select.remove', { ids });
    return true;
  };

  const act = (r: Row, e: Pick<MouseEvent, 'shiftKey'>): void => {
    if (r.kind === 'part') { choose(r.p.id, e.shiftKey); return; }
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
      setClass(node, 'is-frozen', p.frozen === true);
      setAttr(node, 'aria-level', '2');
      setTitle(node, T.partHint);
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

  let follow = '';
  const paint = (): void => {
    scroller.setItems(rows());
    if (!follow) return;
    const at = scroller.indexOfKey(follow);
    if (at < 0) return;
    follow = '';
    scroller.setCurrent(at, true);
  };

  list.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const node = target.closest<HTMLElement>('.ui-steps-row, .ui-steps-part');
    const key = node?.dataset.key;
    if (!node || !key) return;
    scroller.setCurrent(Number(node.dataset.index), false);
    if (node.classList.contains('ui-steps-part')) {
      choose(key.split('/')[1] ?? '', e.shiftKey);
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
    if (chooseStep(step)) return;
    if (n !== docStore.state.step) void runCommand('step.goto', { index: n });
  });
  list.addEventListener('dblclick', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.ui-steps-row');
    if (node) startRename(node);
  });
  list.addEventListener('keydown', (e) => {
    if (e.target !== list || e.altKey || e.ctrlKey || e.metaKey) return;
    const r = scroller.itemAt(scroller.currentIndex);
    if (r?.kind !== 'step') return;
    if (e.key === 'F2') {
      const node = list.querySelector<HTMLElement>(`.ui-steps-row[data-index="${scroller.currentIndex}"]`);
      if (!node) return;
      e.preventDefault();
      startRename(node);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      void runCommand('step.delete', { step: r.step.number });
    }
  });
  const startRename = (node: HTMLElement): void => {
    const n = Number(node.dataset.key?.slice(1));
    const step = docStore.editing()?.steps.find((st) => st.number === n);
    if (!step) return;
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
      if (k.key === 'Enter' || k.key === 'Escape') { finish(k.key === 'Enter'); list.focus(); }
    });
    field.addEventListener('blur', () => finish(true));
  };
  const DRAG = 'application/x-formblocks-steps';
  let dragging: Row | null = null;
  let over: HTMLElement | null = null;
  const rowOf = (target: EventTarget | null): { node: HTMLElement; r: Row } | null => {
    const node = (target as HTMLElement | null)?.closest<HTMLElement>('.ui-steps-row, .ui-steps-part');
    const r = node ? scroller.itemAt(Number(node.dataset.index)) : undefined;
    return node && r ? { node, r } : null;
  };
  const stepOfRow = (r: Row): number => (r.kind === 'step' ? r.step.number : r.p.step ?? 1);
  const partIds = (p: Placement): string[] => (docStore.isSelected(p.id) ? docStore.state.selection.slice() : [p.id]);
  const mark = (node: HTMLElement | null): void => {
    if (over === node) return;
    if (over) setClass(over, 'is-drop', false);
    over = node;
    if (over) setClass(over, 'is-drop', true);
  };
  const reorder = (n: number, to: number): void => {
    const count = docStore.editing()?.steps.length ?? 0;
    if (to < 1 || to > count || to === n) return;
    follow = `s${to}`;
    void runCommand('step.reorder', { step: n, to });
  };
  const moveParts = (p: Placement, to: number, before?: string): void => {
    const count = docStore.editing()?.steps.length ?? 0;
    if (to < 1 || to > count + 1) return;
    const ids = partIds(p);
    if (before !== undefined && ids.includes(before)) return;
    open.add(to);
    follow = `s${to}/${p.id}`;
    void runCommand('step.move_parts', before === undefined ? { ids, step: to } : { ids, step: to, before });
  };
  const nudgePart = (p: Placement, by: number): void => {
    const steps = docStore.editing()?.steps ?? [];
    const n = p.step ?? 1;
    const rows = steps.find((st) => st.number === n)?.placements ?? [];
    const chosen = new Set(partIds(p));
    const at = rows.findIndex((id) => chosen.has(id));
    const end = rows.reduce((last, id, i) => (chosen.has(id) ? i : last), -1);
    if (by < 0 && at > 0) return moveParts(p, n, rows[at - 1]);
    if (by > 0 && end < rows.length - 1) return moveParts(p, n, rows[end + 2]);
    if (by < 0) return moveParts(p, n - 1);
    const next = steps.find((st) => st.number === n + 1)?.placements[0];
    moveParts(p, n + 1, next);
  };

  list.addEventListener('dragstart', (e) => {
    const hit = rowOf(e.target);
    if (!hit || !e.dataTransfer) return;
    dragging = hit.r;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(DRAG, hit.r.key);
  });
  list.addEventListener('dragover', (e) => {
    if (!dragging || !e.dataTransfer?.types.includes(DRAG)) return;
    const hit = rowOf(e.target);
    const target = hit && (hit.r.kind === 'step' || dragging.kind === 'part') ? hit : null;
    mark(target && target.r.key !== dragging.key ? target.node : null);
    if (!target) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  });
  list.addEventListener('dragleave', (e) => { if (!list.contains(e.relatedTarget as Node | null)) mark(null); });
  list.addEventListener('drop', (e) => {
    const from = dragging;
    const hit = rowOf(e.target);
    mark(null);
    dragging = null;
    if (!from || !hit || hit.r.key === from.key) return;
    e.preventDefault();
    if (from.kind === 'part') moveParts(from.p, stepOfRow(hit.r), hit.r.kind === 'part' ? hit.r.p.id : undefined);
    else if (hit.r.kind === 'step') reorder(from.step.number, hit.r.step.number);
  });
  list.addEventListener('dragend', () => { mark(null); dragging = null; });

  list.addEventListener('keydown', (e) => {
    if (e.target !== list || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const r = scroller.itemAt(scroller.currentIndex);
    if (!r) return;
    e.preventDefault();
    e.stopPropagation();
    const by = e.key === 'ArrowUp' ? -1 : 1;
    if (r.kind === 'step') reorder(r.step.number, r.step.number + by);
    else nudgePart(r.p, by);
  });

  const bar = q(host, '.ui-steps-touch');
  const [upBtn, downBtn, addBtn, removeBtn] = ['up', 'down', 'add', 'remove'].map((k) => q<HTMLButtonElement>(bar, `[data-do="${k}"]`)) as [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  const shift = (by: number): void => {
    const r = scroller.itemAt(scroller.currentIndex);
    if (r?.kind === 'step') reorder(r.step.number, r.step.number + by);
    else if (r) nudgePart(r.p, by);
  };
  const paintBar = (): void => {
    setHidden(bar, !fingerButtons());
    if (bar.hidden) return;
    const r = scroller.itemAt(scroller.currentIndex);
    const count = docStore.editing()?.steps.length ?? 0;
    const first = r?.kind === 'step' ? r.step.number <= 1 : (r?.p.step ?? 1) <= 1 && docStore.editing()?.steps[0]?.placements[0] === r?.p.id;
    setDisabled(upBtn, !r || first);
    setDisabled(downBtn, !r || (r.kind === 'step' && r.step.number >= count));
    for (const [b, on] of [[addBtn, tapMode() === 'add'], [removeBtn, tapMode() === 'remove']] as const) {
      setClass(b, 'is-on', on);
      setAttr(b, 'aria-pressed', String(on));
    }
  };
  tapButtonsShown(() => !bar.hidden && bar.offsetParent !== null);
  upBtn.addEventListener('click', () => shift(-1));
  downBtn.addEventListener('click', () => shift(1));
  addBtn.addEventListener('click', () => setTapMode('add'));
  removeBtn.addEventListener('click', () => setTapMode('remove'));
  list.addEventListener('click', paintBar);
  list.addEventListener('keyup', paintBar);
  onTapMode(paintBar);
  onFingerButtons(paintBar);

  input.addEventListener('input', () => { words = input.value.toLowerCase().split(/\s+/).filter(Boolean); paint(); });
  scroller.leadFrom(input);
  docStore.onChange(() => { paint(); paintBar(); });
  paint();
  paintBar();
});
