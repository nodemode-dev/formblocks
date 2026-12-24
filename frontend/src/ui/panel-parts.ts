import '../styles/panels.css';
import { el, escapeHtml, patchList, q, setAttr, setClass, setHidden, setHtml, setText, setTitle, store, stored } from './dom';
import { icon } from './icons';
import { roving, settleRoving } from './roving';
import { S, fill } from './strings';
import { W } from './workspace-strings';

const T = W.part;
let serial = 0;
const nextId = (): string => `ui-pp-${++serial}`;

export interface PartAction { label: string; icon: string; title?: string; on?: () => boolean; run: () => void }

export function iconAction(a: PartAction): HTMLButtonElement {
  const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button">${icon(a.icon)}</button>`);
  b.title = a.title ?? a.label;
  b.setAttribute('aria-label', a.label);
  const paint = (): void => {
    if (!a.on) return;
    setClass(b, 'is-on', a.on());
    setAttr(b, 'aria-pressed', String(a.on()));
  };
  b.addEventListener('click', () => {
    a.run();
    paint();
  });
  paint();
  return b;
}

export interface PanelHeader { node: HTMLElement; actions: HTMLElement; setTitle(text: string): void; setNote(text: string): void }

export function panelHeader(o: { title: string; note?: string; actions?: PartAction[] }): PanelHeader {
  const node = el('<header class="ui-pp-head"><h2 class="ui-pp-title"></h2><span class="ui-pp-note"></span><div class="ui-pp-acts"></div></header>');
  const title = q(node, '.ui-pp-title');
  const note = q(node, '.ui-pp-note');
  const actions = q(node, '.ui-pp-acts');
  setText(title, o.title);
  setText(note, o.note ?? '');
  actions.append(...(o.actions ?? []).map(iconAction));
  return { node, actions, setTitle: (t) => setText(title, t), setNote: (t) => setText(note, t) };
}

export interface PanelSection { node: HTMLElement; body: HTMLElement; actions: HTMLElement; isOpen(): boolean; setOpen(on: boolean): void; setSummary(text: string): void }

export function panelSection(o: { title: string; open?: boolean; keep?: string; summary?: string; actions?: PartAction[] }): PanelSection {
  const id = nextId();
  const key = o.keep ? `formblocks.fold.${o.keep}` : '';
  const node = el(`<section class="ui-pp-sec"><h3 class="ui-pp-sec-head"><button class="ui-sec-toggle" type="button" aria-controls="${id}"><span class="ui-sec-chev">${icon('chevronDown')}</span><span class="ui-sec-name">${escapeHtml(o.title)}</span><span class="ui-sec-sum"></span></button><span class="ui-pp-acts"></span></h3><div class="ui-pp-sec-body" id="${id}"></div></section>`);
  const toggle = q(node, '.ui-sec-toggle');
  const body = q(node, '.ui-pp-sec-body');
  const actions = q(node, '.ui-pp-acts');
  const summary = q(node, '.ui-sec-sum');
  actions.append(...(o.actions ?? []).map(iconAction));
  setText(summary, o.summary ?? '');
  const isOpen = (): boolean => !body.hidden;
  const setOpen = (on: boolean): void => {
    setHidden(body, !on);
    setAttr(toggle, 'aria-expanded', String(on));
    setClass(node, 'is-folded', !on);
    setTitle(toggle, fill(on ? S.column.fold : S.column.open, { name: o.title }));
  };
  const was = key ? stored(key) : null;
  setOpen(was === null ? o.open !== false : was === 'open');
  toggle.addEventListener('click', () => {
    setOpen(!isOpen());
    if (key) store(key, isOpen() ? 'open' : 'closed');
  });
  return { node, body, actions, isOpen, setOpen, setSummary: (t) => setText(summary, t) };
}

export interface Control<V> { node: HTMLElement; value(): V; set(value: V): void; setDisabled(on: boolean): void }

export interface PanelRow { node: HTMLElement; setLabel(text: string): void; setNote(text: string): void }

export function panelRow(label: string, control: HTMLElement | { node: HTMLElement }, o: { note?: string; stack?: boolean } = {}): PanelRow {
  const id = nextId();
  const inner = control instanceof HTMLElement ? control : control.node;
  const node = el(`<div class="ui-pp-row"><span class="ui-pp-label" id="${id}"></span><div class="ui-pp-control"></div><p class="ui-note ui-pp-row-note" hidden></p></div>`);
  const name = q(node, '.ui-pp-label');
  const note = q(node, '.ui-pp-row-note');
  setClass(node, 'is-stacked', o.stack === true);
  q(node, '.ui-pp-control').append(inner);
  const target = inner.matches('input, select, textarea, [role]') ? inner : inner.querySelector<HTMLElement>('input, select, textarea, [role]') ?? inner;
  if (!target.hasAttribute('aria-label')) setAttr(target, 'aria-labelledby', id);
  const setNote = (t: string): void => {
    setText(note, t);
    setHidden(note, !t);
  };
  setText(name, label);
  setNote(o.note ?? '');
  return { node, setLabel: (t) => setText(name, t), setNote };
}

export interface Choice<V extends string> { value: V; label: string; icon?: string; title?: string }

export function segmented<V extends string>(o: { label: string; options: Choice<V>[]; value: V; onChange: (value: V) => void; iconsOnly?: boolean }): Control<V> {
  const node = el(`<div class="ui-display-seg ui-pp-seg" role="radiogroup" aria-label="${escapeHtml(o.label)}"></div>`);
  let value = o.value;
  let off = false;
  const buttons = o.options.map((c) => {
    const b = el<HTMLButtonElement>(`<button class="ui-display-opt" type="button" role="radio">${c.icon ? icon(c.icon) : ''}${o.iconsOnly ? '' : `<span>${escapeHtml(c.label)}</span>`}</button>`);
    b.dataset.value = c.value;
    if (o.iconsOnly) b.setAttribute('aria-label', c.label);
    if (c.title || o.iconsOnly) b.title = c.title ?? c.label;
    return b;
  });
  const paint = (): void => {
    for (const b of buttons) {
      const on = b.dataset.value === value;
      setClass(b, 'is-on', on);
      setAttr(b, 'aria-checked', String(on));
      if (b.disabled !== off) b.disabled = off;
    }
    settleRoving(buttons, buttons.find((b) => b.dataset.value === value));
  };
  const choose = (b: HTMLElement): void => {
    const next = b.dataset.value as V;
    if (next === value || off) return;
    value = next;
    paint();
    o.onChange(next);
  };
  node.append(...buttons);
  node.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.ui-display-opt');
    if (b) choose(b);
  });
  roving(node, () => buttons, choose);
  paint();
  return {
    node,
    value: () => value,
    set: (v) => { value = v; paint(); },
    setDisabled: (on) => { off = on; paint(); },
  };
}

export interface SliderOptions {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  unit?: string;
  /** Typing may go past the slider's ends, up to these. */
  typeMin?: number;
  typeMax?: number;
  /** A double-click on the slider puts this back. */
  first?: number;
  onInput?: (value: number) => void;
  onChange?: (value: number) => void;
}

export function sliderField(o: SliderOptions): Control<number> {
  const step = o.step ?? 1;
  const places = Math.max(0, (String(step).split('.')[1] ?? '').length);
  const node = el(`<div class="ui-pp-slider"><input class="ui-pp-range" type="range" aria-label="${escapeHtml(o.label)}"><span class="ui-pp-num"><input class="ui-input" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(fill(T.value, { label: o.label }))}"><span class="ui-pp-unit" aria-hidden="true">${escapeHtml(o.unit ?? '')}</span></span></div>`);
  const range = q<HTMLInputElement>(node, '.ui-pp-range');
  const field = q<HTMLInputElement>(node, '.ui-input');
  range.min = String(o.min);
  range.max = String(o.max);
  range.step = String(step);
  let value = o.value;
  let told = o.value;
  const lo = o.typeMin ?? o.min;
  const hi = o.typeMax ?? o.max;
  const tidy = (v: number): number => Number(Math.min(hi, Math.max(lo, v)).toFixed(places));
  const paint = (typing = false): void => {
    if (Number(range.value) !== value) range.value = String(value);
    const at = Math.min(1, Math.max(0, (value - o.min) / (o.max - o.min || 1)));
    range.style.setProperty('--ui-pp-at', `${(at * 100).toFixed(2)}%`);
    if (!typing && document.activeElement !== field) field.value = String(value);
  };
  const live = (v: number): void => {
    const next = tidy(v);
    if (next === value) return;
    value = next;
    paint();
    o.onInput?.(value);
  };
  const done = (): void => {
    if (told === value) return;
    told = value;
    o.onChange?.(value);
  };
  range.addEventListener('input', () => live(Number(range.value)));
  range.addEventListener('change', done);
  range.addEventListener('dblclick', () => {
    if (o.first === undefined) return;
    live(o.first);
    done();
  });
  const read = (): number | null => {
    const text = field.value.trim().replace(',', '.').replace('\u2212', '-');
    const v = Number(text);
    return text && Number.isFinite(v) ? v : null;
  };
  const settle = (): void => {
    const v = read();
    if (v !== null) live(v);
    field.value = String(value);
    done();
  };
  field.addEventListener('focus', () => field.select());
  field.addEventListener('blur', settle);
  field.addEventListener('keydown', (e) => {
    const by = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    if (e.key === 'Enter') settle();
    else if (e.key === 'Escape') { field.value = String(value); field.select(); }
    else if (by) {
      live((read() ?? value) + by * step * (e.shiftKey ? 10 : 1));
      field.value = String(value);
      done();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  paint();
  field.value = String(value);
  return {
    node,
    value: () => value,
    set: (v) => {
      value = tidy(v);
      told = value;
      paint();
    },
    setDisabled: (on) => {
      range.disabled = on;
      field.disabled = on;
    },
  };
}

export function toggleField(o: { label: string; value: boolean; onChange: (on: boolean) => void }): Control<boolean> {
  const node = el<HTMLButtonElement>(`<button class="ui-pp-switch" type="button" role="switch" aria-label="${escapeHtml(o.label)}"><span class="ui-pp-knob"></span></button>`);
  let value = o.value;
  const paint = (): void => setAttr(node, 'aria-checked', String(value));
  node.addEventListener('click', () => {
    value = !value;
    paint();
    o.onChange(value);
  });
  paint();
  return { node, value: () => value, set: (v) => { value = v; paint(); }, setDisabled: (on) => { node.disabled = on; } };
}

export function selectField<V extends string>(o: { label: string; options: Array<{ value: V; label: string }>; value: V; onChange: (value: V) => void }): Control<V> & { setOptions(options: Array<{ value: V; label: string }>): void } {
  const node = el<HTMLSelectElement>(`<select class="ui-input ui-pp-select" aria-label="${escapeHtml(o.label)}"></select>`);
  const setOptions = (options: Array<{ value: V; label: string }>): void => {
    const held = node.value;
    patchList(node, options, {
      key: (c) => c.value,
      create: (c) => { const n = document.createElement('option'); n.value = c.value; return n; },
      update: (n, c) => setText(n, c.label),
    });
    if (options.some((c) => c.value === held)) node.value = held;
  };
  setOptions(o.options);
  node.value = o.value;
  node.addEventListener('change', () => o.onChange(node.value as V));
  return { node, value: () => node.value as V, set: (v) => { if (node.value !== v) node.value = v; }, setDisabled: (on) => { node.disabled = on; }, setOptions };
}

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

export function colourField(o: { label: string; value: string; onInput?: (hex: string) => void; onChange: (hex: string) => void }): Control<string> {
  const node = el(`<div class="ui-pp-colour"><input class="ui-display-colour" type="color" aria-label="${escapeHtml(o.label)}"><input class="ui-input ui-pp-hex" type="text" maxlength="7" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(`${o.label}: ${T.colour}`)}" title="${T.colour}"></div>`);
  const swatch = q<HTMLInputElement>(node, '.ui-display-colour');
  const field = q<HTMLInputElement>(node, '.ui-pp-hex');
  let value = o.value.toLowerCase();
  let told = value;
  const paint = (): void => {
    if (swatch.value !== value) swatch.value = value;
    if (document.activeElement !== field) field.value = value.toUpperCase();
  };
  const done = (): void => {
    if (told === value) return;
    told = value;
    o.onChange(value);
  };
  const settle = (): void => {
    const got = HEX.exec(field.value.trim())?.[1]?.toLowerCase();
    if (got) value = `#${got.length === 3 ? [...got].map((c) => c + c).join('') : got}`;
    field.value = value.toUpperCase();
    paint();
    done();
  };
  swatch.addEventListener('input', () => {
    value = swatch.value;
    paint();
    o.onInput?.(value);
  });
  swatch.addEventListener('change', done);
  field.addEventListener('focus', () => field.select());
  field.addEventListener('blur', settle);
  field.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') settle();
    else if (e.key === 'Escape') { field.value = value.toUpperCase(); field.select(); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  paint();
  field.value = value.toUpperCase();
  return {
    node,
    value: () => value,
    set: (v) => { value = v.toLowerCase(); told = value; paint(); },
    setDisabled: (on) => { swatch.disabled = on; field.disabled = on; },
  };
}

export function renameInPlace(name: HTMLElement, o: { value: string; label?: string; max?: number; onDone: (next: string) => void }): void {
  if (name.dataset.renaming) return;
  const field = el<HTMLInputElement>(`<input class="ui-input ui-pp-rename" type="text" maxlength="${o.max ?? 200}" autocomplete="off" spellcheck="false" aria-label="${escapeHtml(o.label ?? T.rename)}">`);
  const from = name.closest<HTMLElement>('[tabindex]');
  field.value = o.value;
  name.dataset.renaming = 'true';
  name.after(field);
  field.focus();
  field.select();
  let over = false;
  const finish = (save: boolean, back: boolean): void => {
    if (over) return;
    over = true;
    delete name.dataset.renaming;
    const next = field.value.trim();
    if (save && next && next !== o.value) setText(name, next);
    field.remove();
    if (back) from?.focus({ preventScroll: true });
    if (save && next && next !== o.value) o.onDone(next);
  };
  field.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault();
    finish(e.key === 'Enter', true);
  });
  for (const type of ['click', 'dblclick', 'pointerdown'] as const) field.addEventListener(type, (e) => e.stopPropagation());
  field.addEventListener('blur', () => finish(true, false));
}

export interface ListItem { id: string; label: string; meta?: string; icon?: string; swatch?: string; title?: string; dim?: boolean }
export interface ListAction { id: string; label: string; icon: string; show?: (item: ListItem) => boolean; on?: (item: ListItem) => boolean; iconOn?: string; always?: boolean; run: (id: string) => void }
export interface PanelListOptions {
  label: string;
  onSelect: (id: string) => void;
  onOpen?: (id: string) => void;
  onRename?: (id: string, name: string) => void;
  onMove?: (id: string, to: number) => void;
  onRemove?: (id: string) => void;
  actions?: ListAction[];
}
export interface PanelList { node: HTMLElement; set(items: ListItem[], selected?: string | null): void; select(id: string | null): void; selected(): string | null; rename(id: string): void; focus(): void }

export function panelList(o: PanelListOptions): PanelList {
  const node = el(`<div class="ui-pp-list" role="listbox" aria-label="${escapeHtml(o.label)}"></div>`);
  const say = el('<span class="ui-pp-say" role="status"></span>');
  const box = el('<div class="ui-pp-listbox"></div>');
  box.append(node, say);
  let items: ListItem[] = [];
  let selected: string | null = null;
  const actions = o.actions ?? [];
  const idOf = (at: EventTarget | null): string | null => (at instanceof Element ? at.closest<HTMLElement>('.ui-pp-item')?.dataset.key ?? null : null);
  const rowOf = (id: string | null): HTMLElement | null => (id === null ? null : node.querySelector<HTMLElement>(`.ui-pp-item[data-key="${CSS.escape(id)}"]`));
  const rows = (): HTMLElement[] => Array.from(node.querySelectorAll<HTMLElement>('.ui-pp-item'));

  const create = (): HTMLElement => {
    const row = el(`<div class="ui-pp-item" role="option" tabindex="-1">${o.onMove ? `<button class="ui-pp-grip" type="button" tabindex="-1" title="${T.moveHint}">${icon('grip')}</button>` : ''}<span class="ui-pp-item-mark"></span><span class="ui-pp-item-name" data-no-i18n></span><span class="ui-pp-item-meta"></span><span class="ui-pp-item-acts"></span></div>`);
    q(row, '.ui-pp-item-acts').append(...actions.map((a) => {
      const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" data-act="${a.id}" title="${escapeHtml(a.label)}" aria-label="${escapeHtml(a.label)}"></button>`);
      setClass(b, 'is-always', a.always === true);
      return b;
    }));
    return row;
  };
  const update = (row: HTMLElement, item: ListItem): void => {
    const mark = q(row, '.ui-pp-item-mark');
    setHtml(mark, item.swatch ? '<span class="ui-pp-swatch"></span>' : item.icon ? icon(item.icon) : '', item.swatch ? 'swatch' : item.icon ?? '');
    setHidden(mark, !item.swatch && !item.icon);
    if (item.swatch) q(mark, '.ui-pp-swatch').style.backgroundColor = item.swatch;
    setText(q(row, '.ui-pp-item-name'), item.label);
    setText(q(row, '.ui-pp-item-meta'), item.meta ?? '');
    setTitle(row, item.title ?? item.label);
    setClass(row, 'is-dim', item.dim === true);
    setClass(row, 'is-on', item.id === selected);
    setAttr(row, 'aria-selected', String(item.id === selected));
    const grip = row.querySelector<HTMLElement>('.ui-pp-grip');
    if (grip) setAttr(grip, 'aria-label', fill(T.move, { name: item.label }));
    for (const a of actions) {
      const b = q(row, `[data-act="${CSS.escape(a.id)}"]`);
      const on = a.on?.(item) === true;
      const glyph = on && a.iconOn ? a.iconOn : a.icon;
      setHtml(b, icon(glyph), glyph);
      setHidden(b, a.show?.(item) === false);
      if (a.on) setAttr(b, 'aria-pressed', String(on));
    }
  };
  const paint = (): void => {
    patchList(node, items, { key: (i) => i.id, create, update });
    settleRoving(rows(), rowOf(selected) ?? undefined);
  };
  const choose = (id: string, tell = true): void => {
    if (id === selected) return;
    selected = id;
    paint();
    if (tell) o.onSelect(id);
  };
  const rename = (id: string): void => {
    const row = rowOf(id);
    const item = items.find((i) => i.id === id);
    if (row && item && o.onRename) renameInPlace(q(row, '.ui-pp-item-name'), { value: item.label, onDone: (next) => o.onRename?.(id, next) });
  };
  const move = (id: string, to: number): void => {
    const from = items.findIndex((i) => i.id === id);
    const at = Math.max(0, Math.min(items.length - 1, to));
    const item = items[from];
    if (!item || at === from) return;
    items = items.filter((i) => i.id !== id);
    items.splice(at, 0, item);
    const held = document.activeElement;
    paint();
    if (held instanceof HTMLElement && node.contains(held)) held.focus({ preventScroll: true });
    setText(say, fill(T.moved, { name: item.label, n: at + 1, of: items.length }));
    o.onMove?.(id, at);
  };

  node.addEventListener('click', (e) => {
    const id = idOf(e.target);
    if (id === null) return;
    const act = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act) { actions.find((a) => a.id === act)?.run(id); return; }
    choose(id);
    rowOf(id)?.focus({ preventScroll: true });
  });
  node.addEventListener('dblclick', (e) => {
    const id = idOf(e.target);
    if (id === null || (e.target as Element).closest('button')) return;
    if (o.onOpen) o.onOpen(id);
    else rename(id);
  });
  node.addEventListener('keydown', (e) => {
    const id = idOf(e.target);
    if (id === null || e.ctrlKey || e.metaKey) return;
    const at = items.findIndex((i) => i.id === id);
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (by && e.altKey) { if (o.onMove) move(id, at + by); }
    else if (e.altKey) return;
    else if (by || e.key === 'Home' || e.key === 'End') {
      const next = items[e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : Math.max(0, Math.min(items.length - 1, at + by))];
      if (next) {
        choose(next.id);
        rowOf(next.id)?.focus();
      }
    } else if (e.key === 'F2') rename(id);
    else if (e.key === 'Delete' && o.onRemove) o.onRemove(id);
    else if ((e.key === 'Enter' || e.key === ' ') && !(e.target as Element).closest('button')) {
      if (o.onOpen && e.key === 'Enter') o.onOpen(id);
      else choose(id);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });

  let drag: { id: string; row: HTMLElement; pointer: number; y: number; tops: number[]; heights: number[]; from: number; to: number } | null = null;
  const lay = (): void => {
    if (!drag) return;
    const d = drag;
    rows().forEach((row, i) => {
      const own = d.heights[d.from] ?? 0;
      const shift = i === d.from ? 0 : i > d.from && i <= d.to ? -own : i < d.from && i >= d.to ? own : 0;
      if (i !== d.from) row.style.transform = shift ? `translateY(${shift}px)` : '';
    });
  };
  const drop = (keep: boolean): void => {
    if (!drag) return;
    const d = drag;
    drag = null;
    setClass(node, 'is-dragging', false);
    setClass(d.row, 'is-held', false);
    for (const row of rows()) row.style.transform = '';
    if (keep) move(d.id, d.to);
  };
  node.addEventListener('pointerdown', (e) => {
    const grip = (e.target as Element).closest<HTMLElement>('.ui-pp-grip');
    const id = idOf(e.target);
    const row = rowOf(id);
    if (!grip || id === null || !row || e.button !== 0) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    const all = rows();
    const from = all.indexOf(row);
    drag = { id, row, pointer: e.pointerId, y: e.clientY, tops: all.map((r) => r.offsetTop), heights: all.map((r) => r.offsetHeight), from, to: from };
    setClass(node, 'is-dragging', true);
    setClass(row, 'is-held', true);
  });
  node.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const d = drag;
    const last = d.tops.length - 1;
    const own = d.tops[d.from] ?? 0;
    const by = Math.max((d.tops[0] ?? 0) - own, Math.min((d.tops[last] ?? 0) - own, e.clientY - d.y));
    d.row.style.transform = `translateY(${by}px)`;
    const middle = own + by + (d.heights[d.from] ?? 0) / 2;
    d.to = d.tops.reduce((best, top, i) => (middle >= top ? i : best), 0);
    lay();
  });
  node.addEventListener('pointerup', (e) => { if (drag?.pointer === e.pointerId) drop(true); });
  node.addEventListener('pointercancel', () => drop(false));
  node.addEventListener('keydown', (e) => {
    if (!drag || e.key !== 'Escape') return;
    e.preventDefault();
    drop(false);
  });

  return {
    node: box,
    set: (next, on = selected) => {
      drop(false);
      items = next.slice();
      selected = on !== null && items.some((i) => i.id === on) ? on : null;
      paint();
    },
    select: (id) => {
      selected = id;
      paint();
      rowOf(id)?.scrollIntoView({ block: 'nearest' });
    },
    selected: () => selected,
    rename,
    focus: () => (rowOf(selected) ?? rows()[0])?.focus(),
  };
}

export function emptyState(o: { icon: string; text: string; wide?: boolean; action?: { label: string; icon?: string; run: () => void } }): HTMLElement {
  const node = el(`<div class="ui-pp-empty"><span class="ui-pp-empty-icon">${icon(o.icon)}</span><p class="ui-pp-empty-text">${escapeHtml(o.text)}</p></div>`);
  setClass(node, 'is-wide', o.wide === true);
  if (o.action) {
    const { label, icon: glyph, run } = o.action;
    const b = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${glyph ? icon(glyph) : ''}<span>${escapeHtml(label)}</span></button>`);
    b.addEventListener('click', run);
    node.append(b);
  }
  return node;
}

export interface TimelineFrame { node: HTMLElement; start: HTMLElement; middle: HTMLElement; end: HTMLElement; names: HTMLElement; tracks: HTMLElement; foot: HTMLElement }

const TIMELINE = 'formblocks.timelineH';
const TIMELINE_STEP = 16;

export function timelineFrame(o: { label: string }): TimelineFrame {
  const node = el(`<section class="ui-tl" aria-label="${escapeHtml(o.label)}"><div class="ui-tl-grip" role="separator" tabindex="0" aria-orientation="horizontal" aria-label="${T.height}" title="${S.split.hint}"></div><header class="ui-tl-head"><div class="ui-tl-start"></div><div class="ui-tl-middle"></div><div class="ui-tl-end"></div></header><div class="ui-tl-body"><div class="ui-tl-names"></div><div class="ui-tl-tracks"></div></div><footer class="ui-tl-foot"></footer></section>`);
  const grip = q(node, '.ui-tl-grip');
  const root = document.documentElement;
  const limit = (name: string): number => {
    const v = getComputedStyle(root).getPropertyValue(name).trim();
    return v.endsWith('vh') ? (parseFloat(v) / 100) * window.innerHeight : parseFloat(v) || 0;
  };
  const set = (px: number | null, keep: boolean): void => {
    if (px === null) root.style.removeProperty('--timeline-h');
    else root.style.setProperty('--timeline-h', `${Math.round(Math.max(limit('--timeline-min'), Math.min(limit('--timeline-max'), px)))}px`);
    if (keep) store(TIMELINE, root.style.getPropertyValue('--timeline-h'));
  };
  const was = parseFloat(stored(TIMELINE) ?? '');
  if (was > 0) set(was, false);
  let from = 0;
  let y = 0;
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    from = node.offsetHeight;
    y = e.clientY;
    setClass(grip, 'is-dragging', true);
  });
  grip.addEventListener('pointermove', (e) => { if (grip.hasPointerCapture(e.pointerId)) set(from + y - e.clientY, false); });
  const end = (): void => {
    if (!grip.classList.contains('is-dragging')) return;
    setClass(grip, 'is-dragging', false);
    set(node.offsetHeight, true);
  };
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
  grip.addEventListener('dblclick', () => set(null, true));
  grip.addEventListener('keydown', (e) => {
    const by = e.key === 'ArrowUp' ? TIMELINE_STEP : e.key === 'ArrowDown' ? -TIMELINE_STEP : 0;
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    set(node.offsetHeight + by, true);
  });
  return { node, start: q(node, '.ui-tl-start'), middle: q(node, '.ui-tl-middle'), end: q(node, '.ui-tl-end'), names: q(node, '.ui-tl-names'), tracks: q(node, '.ui-tl-tracks'), foot: q(node, '.ui-tl-foot') };
}
