import { api, ApiError } from '../io/api';
import { library } from '../io/library';
import { commands } from './commands';
import { docStore } from './doc-store';
import { el, q, setAttr, setClass, setHidden, setHtml, setText, setTitle, store, stored } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { RowScroller } from './parts-list-scroller';
import { saveList } from './parts-list-save';
import { runCommand } from './run';
import { thumbnail } from './side-panel';
import { S, fill, plural } from './strings';
import { currentTab, onTabShown, showTab, tabHost } from './tabs';

const T = S.partsList;

export interface PartRow {
  key: string;
  part: string;
  number: string;
  description: string;
  movedFrom: string[];
  missing: boolean | null;
  printed: boolean;
  submodel: boolean;
  colour: number;
  colourName: string;
  colourValue: string | null;
  count: number;
  ids: string[];
}

interface Answer { scope: string; submodels: string; submodel: string; step: number | null; selectable: boolean; libraryReady: boolean; rows: PartRow[]; count: number; pairs: number; missing: number; revision: number; text?: string }

type Column = 'number' | 'description' | 'colour' | 'count';
const COLUMNS: Column[] = ['number', 'description', 'colour', 'count'];
const SCOPES = ['model', 'submodel', 'step', 'this_step'];
const KEYS = { scope: 'formblocks.partsScope', rows: 'formblocks.partsAsRows', sort: 'formblocks.partsSort' };

const keptSort = (stored(KEYS.sort) ?? '').split(':');
let scope = SCOPES.includes(stored(KEYS.scope) ?? '') ? (stored(KEYS.scope) as string) : 'model';
let asRows = stored(KEYS.rows) === '1';
let sortBy: Column = COLUMNS.includes(keptSort[0] as Column) ? (keptSort[0] as Column) : 'number';
let sortDir = keptSort[1] === '-1' ? -1 : 1;
let words: string[] = [];
let answer: Answer | null = null;

const pictures = new Map<string, string>();
const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const params = (): Record<string, unknown> => ({ scope, submodels: asRows ? 'row' : 'expand', group: sortBy === 'colour' ? 'colour' : 'part' });

function compare(a: PartRow, b: PartRow): number {
  const lost = Number(!!b.missing) - Number(!!a.missing);
  if (lost) return lost;
  let d = 0;
  if (sortBy === 'count') d = a.count - b.count;
  else if (sortBy === 'description') d = natural.compare(a.description || a.number, b.description || b.number);
  else if (sortBy === 'colour') d = natural.compare(a.colourName, b.colourName) || a.colour - b.colour;
  d = d * sortDir;
  return d || natural.compare(a.number, b.number) || a.colour - b.colour;
}

function visible(rows: PartRow[]): PartRow[] {
  const shown = words.length
    ? rows.filter((r) => {
      const hay = `${r.number} ${r.description} ${r.colourName} ${r.colour} ${r.movedFrom.join(' ')}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    : rows.slice();
  return shown.sort(compare);
}

const selectableIds = (r: PartRow): string[] =>
  answer?.selectable ? r.ids.filter((id) => { const p = docStore.placements.get(id); return !!p && !p.hidden; }) : [];

function choose(r: PartRow, e: Pick<MouseEvent, 'shiftKey' | 'metaKey' | 'ctrlKey'>): void {
  if (!answer?.selectable) { notice(T.notHere); return; }
  const ids = selectableIds(r);
  if (!ids.length) { notice(T.allHidden); return; }
  const all = ids.every((id) => docStore.isSelected(id));
  if (e.metaKey || e.ctrlKey) { void runCommand(all ? 'select.remove' : 'select.add', { ids }); return; }
  if (e.shiftKey) { void runCommand('select.add', { ids }); return; }
  void runCommand('select.set', { ids });
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = el<HTMLTextAreaElement>('<textarea class="ui-plist-clip" readonly></textarea>');
    area.value = text;
    document.body.append(area);
    area.select();
    let done = false;
    try { done = document.execCommand('copy'); } catch { done = false; }
    area.remove();
    return done;
  }
}

export async function copyList(): Promise<void> {
  try {
    const got = await api.run('parts.list', { ...params(), text: true });
    const a = got.result as Answer;
    if (await copyText(a.text ?? '')) notice(fill(T.copied, { rows: plural(a.pairs, T.row, T.rows) }), 'ok');
    else notice(T.copyFailed, 'error');
  } catch (err) {
    if (err instanceof ApiError && err.status !== 0) notice(fill(S.refused, { why: err.message.replace(/\.$/, ''), command: 'parts.list' }), 'error');
    else noticeError(err);
  }
}

const G = S.group.model;
commands.add(
  { id: 'partslist.show', title: T.cmdShow.title, summary: T.cmdShow.summary, icon: 'brick', group: G, run: () => showTab('parts') },
  { id: 'partslist.copy', title: T.cmdCopy.title, summary: T.cmdCopy.summary, icon: 'duplicate', group: G, run: () => { void copyList(); } },
  { id: 'partslist.save', title: T.cmdSave.title, summary: T.cmdSave.summary, icon: 'save', group: G, run: () => { void saveList(params()); } },
);

const ROW = [
  '<div class="ui-plist-row" role="option">',
  '<span class="ui-plist-pic">',
  '<img class="ui-plist-img" alt="" decoding="async" draggable="false" hidden>',
  '<span class="ui-plist-mark"></span>',
  '</span>',
  '<span class="ui-plist-desc"></span>',
  '<span class="ui-plist-count"></span>',
  '<span class="ui-plist-sub">',
  '<span class="ui-plist-num"></span><span class="ui-plist-swatch"></span><span class="ui-plist-colour"></span>',
  '</span>',
  '</div>',
].join('');

const sortButton = (c: Column): string => [
  `<button class="ui-plist-sort-btn" type="button" data-col="${c}">${T.columns[c]}`,
  `<span class="ui-plist-dir">${icon('chevronDown')}</span>`,
  '</button>',
].join('');

const actButton = (act: string, label: string, ic: string): string =>
  `<button class="ui-icon-btn" type="button" data-act="${act}" title="${label}" aria-label="${label}">${icon(ic)}</button>`;

function panel(): string {
  const options = SCOPES.map((s) => `<option value="${s}">${T.scopes[s]}</option>`).join('');
  return [
    '<div class="ui-plist">',
    '<div class="ui-plist-tools">',
    `<input class="ui-input" type="search" placeholder="${T.filterShort}" aria-label="${T.filter}" title="${T.filter}" spellcheck="false" autocomplete="off">`,
    `<select class="ui-input" aria-label="${T.scope}" title="${T.scope}">${options}</select>`,
    `<button class="ui-icon-btn" type="button" data-act="rows" aria-pressed="false">${icon('submodel')}</button>`,
    '</div>',
    `<div class="ui-plist-sort" role="group" aria-label="${T.label}">${COLUMNS.map(sortButton).join('')}</div>`,
    `<div class="ui-plist-list ui-vlist" role="listbox" tabindex="0" aria-label="${T.label}"></div>`,
    '<p class="ui-note ui-plist-empty"></p>',
    '<div class="ui-plist-foot">',
    '<span class="ui-plist-left"><span class="ui-plist-where"></span><span class="ui-plist-lost"></span></span>',
    '<span class="ui-plist-total"></span>',
    actButton('copy', T.copy, 'duplicate'),
    actButton('save', T.save, 'save'),
    '</div>',
    '</div>',
  ].join('');
}

tabHost('parts', (host) => {
  host.innerHTML = panel();
  const input = q<HTMLInputElement>(host, 'input');
  const select = q<HTMLSelectElement>(host, 'select');
  const rowsBtn = q<HTMLButtonElement>(host, '[data-act="rows"]');
  const list = q(host, '.ui-plist-list');
  const empty = q(host, '.ui-plist-empty');
  const where = q(host, '.ui-plist-where');
  const lost = q(host, '.ui-plist-lost');
  const total = q(host, '.ui-plist-total');
  const sorts = COLUMNS.map((c) => q<HTMLButtonElement>(host, `[data-col="${c}"]`));
  const px = Math.round(parseFloat(getComputedStyle(list).getPropertyValue('--plist-thumb')) * Math.min(2, window.devicePixelRatio || 1)) || 64;
  select.value = scope;

  const picture = (node: HTMLElement, r: PartRow): void => {
    const img = q<HTMLImageElement>(node, '.ui-plist-img');
    const want = r.missing || r.submodel || !answer?.libraryReady ? '' : `${r.part}|${r.colour}`;
    if (node.dataset.pic === want) return;
    node.dataset.pic = want;
    setHidden(img, true);
    img.removeAttribute('src');
    if (!want) return;
    const show = (url: string): void => {
      if (node.dataset.pic !== want) return;
      img.src = url;
      setHidden(img, false);
    };
    const known = pictures.get(want);
    if (known) { show(known); return; }
    thumbnail(r.part, r.colour, px).then((url) => { pictures.set(want, url); show(url); }, () => undefined);
  };

  const paintRow = (node: HTMLElement, r: PartRow): void => {
    setClass(node, 'is-missing', !!r.missing);
    setClass(node, 'is-use', r.submodel);
    const ids = selectableIds(r);
    const on = ids.length > 0 && ids.every((id) => docStore.isSelected(id));
    setClass(node, 'is-selected', on);
    setAttr(node, 'aria-selected', String(on));
    setHtml(q(node, '.ui-plist-mark'), r.missing ? icon('warn') : r.submodel ? icon('submodel') : '', r.missing ? 'warn' : r.submodel ? 'use' : 'none');
    picture(node, r);
    setText(q(node, '.ui-plist-desc'), r.description || (r.missing ? T.missing : r.number));
    setText(q(node, '.ui-plist-num'), r.number);
    const sw = q(node, '.ui-plist-swatch');
    const value = r.colourValue ?? '';
    if (sw.dataset.value !== value) { sw.dataset.value = value; sw.style.background = value; }
    setText(q(node, '.ui-plist-colour'), `${r.colourName || T.columns.colour} · ${r.colour}`);
    setText(q(node, '.ui-plist-count'), String(r.count));
    const far = !answer?.selectable;
    setClass(node, 'is-far', far);
    const moved = r.movedFrom.length ? ` · ${fill(T.moved, { from: r.movedFrom.join(', '), to: r.number })}` : '';
    const kind = r.submodel ? `${T.submodel} · ` : '';
    const what = `${kind}${r.number} · ${r.description || (r.missing ? T.missing : '')} · ${r.colourName} (${r.colour}) · ${r.count}`;
    setTitle(node, `${what}${moved}${far ? `\n${T.notHere}` : ''}`);
  };

  const scroller = new RowScroller<PartRow>(list, {
    rowVar: '--plist-row-h',
    idPrefix: 'ui-plist-row',
    key: (r) => r.key,
    create: () => el(ROW),
    update: paintRow,
    activate: (r, _i, e) => choose(r, e),
  });

  const paint = (): void => {
    const rows = answer ? visible(answer.rows) : [];
    scroller.setItems(rows);
    const a = answer;
    let note = '';
    if (!a) note = T.counting;
    else if (!a.rows.length) note = a.scope === 'this_step' ? T.emptyStep : T.empty;
    else if (!rows.length) note = T.noMatch;
    setText(empty, note);
    setHidden(empty, !note);
    const scopeName = a ? T.scopes[a.scope] ?? '' : '';
    const lostText = a?.missing ? fill(T.missingCount, { n: a.missing }) : '';
    setText(where, scopeName);
    setText(lost, lostText);
    const left = where.parentElement;
    if (left) setTitle(left, a ? [scopeName, a.submodel, lostText].filter(Boolean).join(' · ') : '');
    const parts = a ? plural(a.count, T.part, T.parts) : '';
    const all = a ? plural(a.pairs, T.row, T.rows) : '';
    setText(total, !a ? '' : words.length ? fill(T.shown, { shown: rows.length, rows: all }) : fill(T.total, { parts, rows: all }));
    setTitle(total, a ? fill(T.total, { parts, rows: all }) : '');
  };

  const paintControls = (): void => {
    setClass(rowsBtn, 'is-on', asRows);
    setAttr(rowsBtn, 'aria-pressed', String(asRows));
    setTitle(rowsBtn, asRows ? T.asParts : T.asRows);
    setAttr(rowsBtn, 'aria-label', T.asRows);
    for (const b of sorts) {
      const c = b.dataset.col as Column;
      const on = c === sortBy;
      setClass(b, 'is-on', on);
      setClass(b, 'is-up', on && sortDir < 0);
      setAttr(b, 'aria-pressed', String(on));
      setTitle(b, fill(T.sortBy, { column: T.columns[c] ?? c }));
    }
  };

  let busy = false;
  let again = false;
  let loaded = '';
  let edits = 0;
  const want = (): string => {
    const s = docStore.state;
    const step = scope === 'step' || scope === 'this_step' ? s.step : 0;
    return JSON.stringify([edits, step, s.submodel, scope, asRows, !!library.status?.index_ready]);
  };

  const load = async (): Promise<void> => {
    if (busy) { again = true; return; }
    busy = true;
    try {
      do {
        again = false;
        const asked = want();
        const got = await api.run('parts.list', params());
        answer = got.result as Answer;
        loaded = asked;
        paint();
      } while (again);
    } catch (err) {
      loaded = '';
      if (!(err instanceof ApiError && err.status === 0)) noticeError(err);
    } finally {
      busy = false;
    }
  };

  const refresh = (): void => {
    if (currentTab() !== 'parts' || !docStore.ready) return;
    if (want() !== loaded) void load();
  };

  list.addEventListener('click', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.ui-plist-row');
    const r = node ? scroller.itemAt(Number(node.dataset.index)) : undefined;
    if (r) choose(r, e);
  });
  host.addEventListener('click', (e) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'copy') void copyList();
    else if (act === 'save') void saveList(params());
    else if (act === 'rows') {
      asRows = !asRows;
      store(KEYS.rows, asRows ? '1' : '0');
      paintControls();
      refresh();
    }
    const col = (e.target as HTMLElement).closest<HTMLElement>('[data-col]')?.dataset.col as Column | undefined;
    if (!col) return;
    if (col === sortBy) sortDir = -sortDir;
    else { sortBy = col; sortDir = col === 'count' ? -1 : 1; }
    store(KEYS.sort, `${sortBy}:${sortDir}`);
    paintControls();
    paint();
  });
  select.addEventListener('change', () => {
    scope = SCOPES.includes(select.value) ? select.value : 'model';
    store(KEYS.scope, scope);
    refresh();
  });
  input.addEventListener('input', () => { words = input.value.toLowerCase().split(/\s+/).filter(Boolean); paint(); });
  scroller.leadFrom(input);

  let selection = '';
  docStore.onChange((change) => {
    if (change.reset || change.submodels || change.touched.size || change.removed.size) edits++;
    const now = docStore.state.selection.join();
    if (now !== selection) {
      selection = now;
      scroller.refresh();
      for (let i = 0; now && i < scroller.length; i++) {
        const r = scroller.itemAt(i);
        if (r && r.ids.some((id) => docStore.isSelected(id))) { scroller.reveal(i); break; }
      }
    }
    refresh();
  });
  library.onChange(() => refresh());
  onTabShown((tab) => { if (tab === 'parts') refresh(); });
  paintControls();
  paint();
  refresh();
});
