import type { Placement, SubmodelInfo } from '../io/api';
import { commands } from './commands';
import { askPart, colourOf, onColours, partInfo } from '../io/lookup';
import { docStore } from './doc-store';
import { el, patchList, q, setAttr, setClass, setHidden, setHtml, setText, setTitle } from './dom';
import { freeze, isFrozen, unfreeze } from './freeze';
import { icon } from './icons';
import { notice } from './notice';
import { RowScroller } from './parts-list-scroller';
import { openRowMenu, type RowAction } from './row-menu';
import { runCommand } from './run';
import { deleteSubmodel, makeIndependent, packSelection, renameSubmodel, unpack } from './submodel-actions';
import { SM } from './submodel-strings';
import { onTabShown, tabHost } from './tabs';
import { S, fill, plural } from './strings';
import { TL } from './tool-strings';
import { UX } from './ux-strings';

const T = S.tree;
const MAX_DEPTH = 8;

interface Row { key: string; p: Placement; depth: number; inner: boolean; top: string }

const ROW = [
  '<div class="ui-tree-row" role="treeitem">',
  '<button class="ui-tree-twist" type="button" tabindex="-1"></button>',
  '<span class="ui-tree-swatch"></span><span class="ui-tree-name"></span><span class="ui-tree-num"></span><span class="ui-tree-step"></span>',
  '<button class="ui-tree-eye" type="button" tabindex="-1"></button>',
  '</div>',
].join('');
const SUB = `<button class="ui-tree-sub" type="button"><span class="ui-tree-sub-name"></span><span class="ui-tree-sub-uses"></span></button>`;

const expanded = new Set<string>();
let filterText = '';

const subOf = (p: Placement): SubmodelInfo | undefined => (p.use ? docStore.byName(p.part) : undefined);

function nameOf(p: Placement): { name: string; missing: boolean } {
  if (p.use) {
    const s = subOf(p);
    return { name: s?.title || s?.name || p.part, missing: false };
  }
  const info = partInfo(p.part);
  if (info === undefined) void askPart(p.part).then(() => schedule());
  return { name: info?.description || p.part.replace(/\.dat$/i, ''), missing: info === null };
}

function matches(p: Placement, words: string[]): boolean {
  if (!words.length) return true;
  const hay = `${p.id} ${p.part} ${nameOf(p).name} ${colourOf(p.colour)?.label ?? ''} ${p.colour}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

function rows(): Row[] {
  const out: Row[] = [];
  const words = filterText.toLowerCase().split(/\s+/).filter(Boolean);
  const walk = (list: Placement[], depth: number, prefix: string, top: string | null, seen: Set<string>): void => {
    for (const p of list) {
      const key = prefix ? `${prefix}/${p.id}` : p.id;
      const t = top ?? p.id;
      const sub = subOf(p);
      if (matches(p, words) || depth > 0) out.push({ key, p, depth, inner: depth > 0, top: t });
      if (sub && expanded.has(key) && depth < MAX_DEPTH && !seen.has(sub.key)) {
        const next = new Set(seen);
        next.add(sub.key);
        walk(docStore.placementsOf(sub), depth + 1, key, t, next);
      }
    }
  };
  const editing = docStore.editing();
  walk(docStore.placementsOf(editing), 0, '', null, new Set(editing ? [editing.key] : []));
  return out;
}

let schedule: () => void = () => undefined;

type Keys = Pick<MouseEvent, 'shiftKey' | 'metaKey' | 'ctrlKey'>;

function select(id: string, e: Keys): void {
  if (isFrozen(id)) { notice(TL.freeze.say); return; }
  const toggle = e.metaKey || e.ctrlKey;
  if (e.shiftKey) { if (!docStore.isSelected(id)) void runCommand('select.add', { ids: [id] }); return; }
  if (toggle) { void runCommand(docStore.isSelected(id) ? 'select.remove' : 'select.add', { ids: [id] }); return; }
  void runCommand('select.set', { ids: [id] });
}

tabHost('model', (host) => {
  host.innerHTML = [
    '<div class="ui-tree">',
    '<div class="ui-tree-filter">',
    `<input class="ui-input" type="search" placeholder="${T.filter}" aria-label="${T.filter}" spellcheck="false" autocomplete="off">`,
    '</div>',
    '<div class="ui-tree-head"><span class="ui-tree-title"></span><span class="ui-tree-count"></span></div>',
    `<div class="ui-tree-list ui-vlist" role="tree" tabindex="0" aria-label="${T.label}" aria-multiselectable="true"></div>`,
    `<div class="ui-tree-empty"><p class="ui-tree-empty-text"></p><button class="ui-btn" type="button" data-cmd="parts.focus">${icon('search')}${UX.parts.find}</button></div>`,
    '<div class="ui-tree-subs">',
    `<div class="ui-tree-subs-head">${T.submodels}</div>`,
    '<div class="ui-tree-subs-list"></div>',
    '</div>',
    '</div>',
  ].join('');
  const input = q<HTMLInputElement>(host, 'input');
  const list = q(host, '.ui-tree-list');
  const empty = q(host, '.ui-tree-empty');
  const title = q(host, '.ui-tree-title');
  const count = q(host, '.ui-tree-count');
  const subs = q(host, '.ui-tree-subs-list');
  const subsBox = q(host, '.ui-tree-subs');
  const emptyText = q(empty, '.ui-tree-empty-text');
  const find = q(empty, '.ui-btn');
  let lastSelection = '';

  const toggle = (r: Row, open?: boolean): void => {
    if (!subOf(r.p)) return;
    const now = expanded.has(r.key);
    if (open === now) return;
    if (now) expanded.delete(r.key);
    else expanded.add(r.key);
    paint();
  };

  const paintRow = (node: HTMLElement, r: Row): void => {
    const p = r.p;
    const { name, missing } = nameOf(p);
    const sub = subOf(p);
    setAttr(node, 'aria-level', String(r.depth + 1));
    node.style.setProperty('--depth', String(r.depth));
    setClass(node, 'is-inner', r.inner);
    setClass(node, 'is-hidden', p.hidden);
    setClass(node, 'is-frozen', p.frozen === true);
    setClass(node, 'is-missing', missing);
    const on = !r.inner && docStore.isSelected(p.id);
    setClass(node, 'is-selected', on);
    setAttr(node, 'aria-selected', String(on));
    const twist = q<HTMLButtonElement>(node, '.ui-tree-twist');
    const open = expanded.has(r.key);
    setHtml(twist, sub ? icon(open ? 'chevronDown' : 'chevronRight') : '', sub ? (open ? 'open' : 'shut') : 'none');
    setAttr(twist, 'aria-label', sub ? (open ? T.collapse : T.expand) : '');
    if (sub) setAttr(node, 'aria-expanded', String(open));
    else node.removeAttribute('aria-expanded');
    const swatch = q(node, '.ui-tree-swatch');
    const colour = colourOf(p.colour);
    const value = colour?.value ?? '';
    if (swatch.dataset.value !== value) { swatch.dataset.value = value; swatch.style.background = value; }
    setTitle(swatch, colour ? `${colour.label} (${p.colour})` : String(p.colour));
    setText(q(node, '.ui-tree-name'), missing ? fill(T.missing, { name }) : name);
    setText(q(node, '.ui-tree-num'), p.use ? T.use : p.part.replace(/\.dat$/i, ''));
    const at = q(node, '.ui-tree-step');
    setText(at, String(p.step ?? 1));
    setTitle(at, fill(S.stepsTab.step, { n: p.step ?? 1 }));
    const eye = q<HTMLButtonElement>(node, '.ui-tree-eye');
    setHidden(eye, r.inner);
    const cold = p.frozen === true && !p.hidden;
    const does = p.hidden ? T.show : cold ? TL.freeze.row : T.hide;
    setHtml(eye, icon(p.hidden ? 'eyeOff' : cold ? 'snow' : 'eye'), p.hidden ? 'off' : cold ? 'cold' : 'on');
    setAttr(eye, 'aria-label', does);
    setTitle(eye, does);
    setTitle(node, `${p.id} · ${name}`);
  };

  const scroller = new RowScroller<Row>(list, {
    rowVar: '--tree-row-h',
    idPrefix: 'ui-tree-row',
    key: (r) => r.key,
    create: () => el(ROW),
    update: paintRow,
    activate: (r, _i, e) => {
      if (e.key === 'Enter' && !r.inner && r.p.use && !e.shiftKey && !e.ctrlKey && !e.metaKey) void runCommand('submodel.enter', { id: r.p.id });
      else select(r.top, e);
    },
    side: (r, _i, dir) => toggle(r, dir === 'in'),
  });

  const paint = (): void => {
    const editing = docStore.editing();
    const all = rows();
    scroller.setItems(all);
    setText(title, editing?.main ? S.status.main : (editing?.title || editing?.name || ''));
    setText(count, plural(docStore.placementsOf(editing).length, S.status.part, S.status.parts));
    setText(emptyText, filterText ? T.noMatch : UX.parts.empty);
    setHidden(find, filterText !== '');
    setHidden(empty, all.length > 0);
    const others = docStore.allSubmodels().filter((s) => !s.main);
    patchList<SubmodelInfo>(subs, others, {
      key: (s) => s.key,
      create: () => el(SUB),
      update: (node, s) => {
        setText(q(node, '.ui-tree-sub-name'), s.title || s.name);
        setText(q(node, '.ui-tree-sub-uses'), s.uses ? plural(s.uses, T.useWord, T.usesWord) : T.unused);
        setClass(node, 'is-unused', s.uses === 0);
        setClass(node, 'is-editing', s.key === editing?.key);
        setTitle(node, fill(T.enterSub, { name: s.name }));
      },
    });
    setHidden(subsBox, others.length === 0);
    const sel = docStore.state.selection.join();
    if (sel !== lastSelection) {
      lastSelection = sel;
      const first = all.findIndex((r) => !r.inner && docStore.isSelected(r.p.id));
      if (first >= 0) scroller.reveal(first);
    }
  };

  let queued = false;
  schedule = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; paint(); });
  };

  const rowActions = (r: Row): RowAction[] => {
    const p = r.p;
    const ids = docStore.isSelected(p.id) ? docStore.state.selection.slice() : [p.id];
    const sub = subOf(p);
    const out: RowAction[] = [];
    if (sub) out.push(
      { id: 'edit', label: SM.edit, icon: 'submodel', keys: 'Enter', run: () => { void runCommand('submodel.enter', { id: p.id }); } },
      { id: 'rename', label: SM.rename, icon: 'rename', keys: 'F2', run: () => renameSubmodel(sub.name) },
      { id: 'independent', label: SM.independent, icon: 'duplicate', hint: SM.independentHint, run: () => makeIndependent(p.id) },
      { id: 'unpack', label: SM.unpack.title, icon: 'ungroup', keys: commands.get('submodel.unpack')?.keys, run: () => unpack(p.id) },
    );
    out.push(
      { id: 'pack', label: SM.pack.title, icon: 'submodel', keys: commands.get('submodel.pack')?.keys, hint: SM.pack.summary, run: packSelection },
      { id: 'hide', label: p.hidden ? SM.show : SM.hide, icon: p.hidden ? 'showPart' : 'hidePart', run: () => { void runCommand(p.hidden ? 'part.show' : 'part.hide', { ids }); } },
      { id: 'freeze', label: p.frozen ? TL.freeze.row : TL.freeze.short, icon: p.frozen ? 'unfreeze' : 'freeze', keys: p.frozen ? undefined : commands.get('edit.freeze')?.keys, run: () => { if (p.frozen) unfreeze([p.id]); else freeze(ids); } },
      { id: 'delete', label: SM.del, icon: 'delete', keys: commands.get('edit.delete')?.keys, run: () => { void runCommand('part.delete', { ids }); } },
    );
    return out;
  };

  const menuAt = (index: number, at: { x: number; y: number }): void => {
    const r = scroller.itemAt(index);
    if (!r || r.inner) return;
    if (!docStore.isSelected(r.p.id) && !r.p.frozen) void runCommand('select.set', { ids: [r.p.id] });
    openRowMenu(rowActions(r), at, list, fill(SM.menu, { name: nameOf(r.p).name }));
  };

  list.addEventListener('contextmenu', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.ui-tree-row');
    if (!node) return;
    e.preventDefault();
    const index = Number(node.dataset.index);
    scroller.setCurrent(index, false);
    menuAt(index, { x: e.clientX, y: e.clientY });
  });

  list.addEventListener('keydown', (e) => {
    if (e.target !== list) return;
    const index = scroller.currentIndex;
    const r = scroller.itemAt(index);
    if (!r || r.inner) return;
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      e.preventDefault();
      const b = (list.querySelector<HTMLElement>(`.ui-tree-row[data-index="${index}"]`) ?? list).getBoundingClientRect();
      menuAt(index, { x: b.left + b.width / 3, y: b.bottom });
    } else if (e.key === 'F2') {
      const sub = subOf(r.p);
      if (!sub) return;
      e.preventDefault();
      renameSubmodel(sub.name);
    }
  });

  const subActions = (s: SubmodelInfo): RowAction[] => [
    { id: 'edit', label: SM.edit, icon: 'submodel', keys: 'Enter', run: () => { void runCommand('submodel.enter', { name: s.name }); } },
    { id: 'rename', label: SM.rename, icon: 'rename', keys: 'F2', run: () => renameSubmodel(s.name) },
    { id: 'delete', label: SM.delSub, icon: 'delete', keys: 'Delete', run: () => deleteSubmodel(s.name) },
  ];
  const subOfNode = (target: EventTarget | null): { node: HTMLElement; s: SubmodelInfo } | null => {
    const node = (target as HTMLElement | null)?.closest<HTMLElement>('.ui-tree-sub');
    const s = node?.dataset.key ? docStore.submodels.get(node.dataset.key) : undefined;
    return node && s ? { node, s } : null;
  };
  subs.addEventListener('contextmenu', (e) => {
    const hit = subOfNode(e.target);
    if (!hit) return;
    e.preventDefault();
    openRowMenu(subActions(hit.s), { x: e.clientX, y: e.clientY }, hit.node, fill(SM.menu, { name: hit.s.title || hit.s.name }));
  });
  subs.addEventListener('keydown', (e) => {
    const hit = subOfNode(e.target);
    if (!hit) return;
    if (e.key === 'F2') { e.preventDefault(); renameSubmodel(hit.s.name); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); deleteSubmodel(hit.s.name); return; }
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      e.preventDefault();
      const b = hit.node.getBoundingClientRect();
      openRowMenu(subActions(hit.s), { x: b.left + b.width / 3, y: b.bottom }, hit.node, fill(SM.menu, { name: hit.s.title || hit.s.name }));
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const rows = Array.from(subs.querySelectorAll<HTMLElement>('.ui-tree-sub'));
    rows[rows.indexOf(hit.node) + step]?.focus();
  });

  list.addEventListener('click', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.ui-tree-row');
    const key = node?.dataset.key;
    if (!node || !key) return;
    const top = key.split('/')[0] ?? key;
    const id = key.split('/').pop() ?? key;
    if ((e.target as HTMLElement).closest('.ui-tree-twist')) {
      const r = scroller.itemAt(Number(node.dataset.index));
      if (r) toggle(r);
      return;
    }
    if ((e.target as HTMLElement).closest('.ui-tree-eye')) {
      const p = docStore.placements.get(id);
      if (p?.frozen && !p.hidden) unfreeze([id]);
      else if (p) void runCommand(p.hidden ? 'part.show' : 'part.hide', { ids: [id] });
      return;
    }
    select(top, e);
  });
  list.addEventListener('dblclick', (e) => {
    const key = (e.target as HTMLElement).closest<HTMLElement>('.ui-tree-row')?.dataset.key;
    const p = key && !key.includes('/') ? docStore.placements.get(key) : undefined;
    if (p?.use) void runCommand('submodel.enter', { id: p.id });
  });
  subs.addEventListener('click', (e) => {
    const key = (e.target as HTMLElement).closest<HTMLElement>('.ui-tree-sub')?.dataset.key;
    const s = key ? docStore.submodels.get(key) : undefined;
    if (s) void runCommand('submodel.enter', { name: s.name });
  });
  input.addEventListener('input', () => { filterText = input.value.trim(); paint(); });
  scroller.leadFrom(input);

  docStore.onChange(paint);
  onColours(schedule);
  onTabShown('model', () => { lastSelection = ''; paint(); });
  paint();
});
