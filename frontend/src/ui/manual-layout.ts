import { api } from '../io/api';
import { docStore } from './doc-store';
import { el, patchList, q, setClass, setDisabled, setText, setTitle } from './dom';
import { icon } from './icons';
import { noticeError } from './notice';
import { S, fill } from './strings';

const T = S.manual.layout;
const PER_PAGE_MAX = 6;
const DRAG = 'application/x-formblocks-parts';

interface Part { id: string; description: string; number: string; colourValue: string | null; submodel: boolean; exploded: { axis: string | number[]; distance: number | null } | null }
interface LayoutStep { number: number; parts: Part[]; break: boolean; per_page: number | null; parts_list: boolean }
interface Callout { submodel: string; title: string; on: boolean; at: number | null }
interface Layout { submodel: string; mode: 'auto' | 'manual'; steps: LayoutStep[]; callouts: Callout[] }

function options(select: HTMLSelectElement, values: Array<[string, string]>): void {
  for (const [v, words] of values) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = words;
    select.append(o);
  }
}

export class ManualLayoutPanel {
  readonly root = el<HTMLDetailsElement>(`<details class="ui-man-custom ui-man-layout"><summary class="ui-man-sum">${T.title}</summary><div class="ui-man-custom-body"></div></details>`);
  private readonly auto = el<HTMLInputElement>('<input type="radio" name="man-layout-mode" value="auto">');
  private readonly manual = el<HTMLInputElement>('<input type="radio" name="man-layout-mode" value="manual">');
  private readonly reset = el<HTMLButtonElement>(`<button class="ui-btn" type="button" title="${T.resetNote}">${T.reset}</button>`);
  private readonly list = el('<div class="ui-man-lay-steps" role="list"></div>');
  private readonly blank = el(`<p class="ui-note ui-man-lay-blank" hidden>${T.empty}</p>`);
  private readonly status = el('<p class="ui-note ui-man-lay-status"></p>');
  private readonly moveTo = el<HTMLInputElement>(`<input class="ui-input ui-man-num-input" type="number" min="1" step="1" aria-label="${T.moveTo}" title="${T.moveTo}">`);
  private readonly move = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.move}</button>`);
  private readonly moveNew = el<HTMLButtonElement>(`<button class="ui-btn" type="button" title="${T.moveNewNote}">${T.moveNew}</button>`);
  private readonly axis = el<HTMLSelectElement>(`<select class="ui-input" aria-label="${T.axisLabel}" title="${T.axisLabel}"></select>`);
  private readonly distance = el<HTMLInputElement>(`<input class="ui-input ui-man-num-input" type="number" min="1" max="2000" step="10" placeholder="${T.distanceAuto}" aria-label="${T.distance}" title="${T.distance}">`);
  private readonly pull = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${icon('explode')}<span>${T.pullDo}</span></button>`);
  private readonly inPlace = el<HTMLButtonElement>(`<button class="ui-btn" type="button" title="${T.inPlaceNote}">${T.inPlace}</button>`);
  private readonly subs = el('<div class="ui-man-lay-subs"></div>');
  private readonly noSubs = el(`<p class="ui-note ui-man-lay-blank">${T.noSubs}</p>`);
  private readonly chosen = new Set<string>();
  private data: Layout | null = null;
  private sending = false;
  private locked = false;
  private stale = false;
  private stop: (() => void) | null = null;

  constructor() {
    const body = q(this.root, '.ui-man-custom-body');
    const row = (label: string, ...kids: HTMLElement[]): HTMLElement => {
      const r = el('<div class="ui-man-row"><span class="ui-man-label"></span><div class="ui-man-field ui-man-lay-tools"></div></div>');
      setText(q(r, '.ui-man-label'), label);
      q(r, '.ui-man-field').append(...kids);
      return r;
    };
    const seg = el(`<div class="ui-man-seg" role="radiogroup" aria-label="${T.mode}"></div>`);
    for (const input of [this.auto, this.manual]) {
      const l = el('<label class="ui-man-seg-item"><span></span></label>');
      setText(q(l, 'span'), T.modes[input.value] ?? input.value);
      l.prepend(input);
      seg.append(l);
    }
    options(this.axis, Object.entries(T.axes));
    body.append(
      el(`<p class="ui-note ui-man-custom-note">${T.note}</p>`),
      row(T.mode, seg, this.reset),
      row(T.steps, this.list, this.status),
      row(T.moveTo, this.moveTo, this.move, this.moveNew),
      row(T.pull, this.axis, this.distance, this.pull, this.inPlace),
      row(T.subs, this.subs),
    );
    this.list.append(this.blank);
    this.subs.append(this.noSubs);
    seg.addEventListener('change', () => { void this.send('manual.layout_mode', { mode: this.manual.checked ? 'manual' : 'auto' }); });
    this.reset.addEventListener('click', () => { void this.send('manual.layout_reset', {}); });
    this.move.addEventListener('click', () => {
      const to = Math.round(Number(this.moveTo.value));
      if (to >= 1 && this.chosen.size) void this.send('manual.layout_move', { ids: [...this.chosen], to });
    });
    this.moveNew.addEventListener('click', () => {
      const first = [...this.chosen][0];
      const at = this.data?.steps.find((s) => s.parts.some((p) => p.id === first))?.number ?? this.data?.steps.length ?? 0;
      if (this.chosen.size) void this.send('manual.layout_move', { ids: [...this.chosen], to: at + 1, new: true });
    });
    this.pull.addEventListener('click', () => {
      const d = Number(this.distance.value);
      const params: Record<string, unknown> = { ids: [...this.chosen], axis: this.axis.value };
      if (this.distance.value && d > 0) params.distance = d;
      if (this.chosen.size) void this.send('manual.layout_explode', params);
    });
    this.inPlace.addEventListener('click', () => { if (this.chosen.size) void this.send('manual.layout_explode', { ids: [...this.chosen], off: true }); });
    this.root.addEventListener('toggle', () => { if (this.root.open) void this.load(); });
  }

  attach(): void {
    this.stop ??= docStore.onChange(() => {
      if (!this.root.open) { this.stale = true; return; }
      if (!this.sending && !this.locked) void this.load();
    });
    if (this.root.open || this.stale) void this.load();
  }

  detach(): void {
    this.stop?.();
    this.stop = null;
  }

  setBusy(on: boolean): void {
    this.locked = on;
    this.root.classList.toggle('ui-man-off', on);
  }

  async load(): Promise<void> {
    this.stale = false;
    try {
      this.paint((await api.run('manual.layout', {})).result as Layout);
    } catch (err) {
      setText(this.status, err instanceof Error ? err.message : String(err));
    }
  }

  private async send(name: string, params: Record<string, unknown>): Promise<void> {
    if (this.sending || this.locked) return;
    this.sending = true;
    try {
      this.paint((await api.run(name, params)).result as Layout);
    } catch (err) {
      noticeError(err);
      if (this.data) this.paint(this.data);
    } finally {
      this.sending = false;
    }
  }

  private paint(d: Layout): void {
    this.data = d;
    this.auto.checked = d.mode === 'auto';
    this.manual.checked = d.mode === 'manual';
    setClass(this.list, 'ui-man-lay-auto', d.mode === 'auto');
    const alive = new Set(d.steps.flatMap((s) => s.parts.map((p) => p.id)));
    for (const id of [...this.chosen]) if (!alive.has(id)) this.chosen.delete(id);
    patchList(this.list, d.steps, { key: (s) => `s${s.number}`, create: () => this.stepRow(), update: (node, s) => this.fillStep(node, s, d.steps.length) });
    this.blank.hidden = alive.size > 0;
    this.moveTo.max = String(Math.max(1, d.steps.length));
    patchList(this.subs, d.callouts, { key: (c) => c.submodel, create: () => this.subRow(), update: (node, c) => this.fillSub(node, c, d.steps.length) });
    this.noSubs.hidden = d.callouts.length > 0;
    this.paintChoice();
  }

  private paintChoice(): void {
    for (const chip of this.list.querySelectorAll<HTMLElement>('.ui-man-chip')) {
      const on = this.chosen.has(chip.dataset.key ?? '');
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const none = this.chosen.size === 0;
    for (const b of [this.move, this.moveNew, this.pull, this.inPlace]) setDisabled(b, none);
    setText(this.status, none ? T.noneChosen : fill(T.chosen, { n: this.chosen.size }));
  }

  private stepRow(): HTMLElement {
    const r = el(`<div class="ui-man-lay-step" role="listitem"><div class="ui-man-lay-head"><span class="ui-man-lay-num"></span>` +
      `<label class="ui-man-switch"><input type="checkbox" data-f="break"><span>${T.newPage}</span></label>` +
      `<label class="ui-man-switch"><input type="checkbox" data-f="parts_list"><span>${T.partsBox}</span></label>` +
      `<span class="ui-man-lay-perlabel">${S.manual.perPageLabel}</span><select class="ui-input ui-man-lay-per" aria-label="${T.perPage}" title="${T.perPage}"></select>` +
      `<button class="ui-icon-btn" type="button" data-f="up" title="${T.up}" aria-label="${T.up}">${icon('chevronUp')}</button>` +
      `<button class="ui-icon-btn" type="button" data-f="down" title="${T.down}" aria-label="${T.down}">${icon('chevronDown')}</button></div>` +
      `<div class="ui-man-lay-parts"></div></div>`);
    const per = q<HTMLSelectElement>(r, 'select');
    options(per, [['0', T.perPageOwn], ...Array.from({ length: PER_PAGE_MAX }, (_, i): [string, string] => [String(i + 1), String(i + 1)])]);
    const number = (): number => Number(r.dataset.number);
    q<HTMLInputElement>(r, '[data-f="break"]').addEventListener('change', (e) => { void this.send('manual.layout_page', { step: number(), break: (e.target as HTMLInputElement).checked }); });
    q<HTMLInputElement>(r, '[data-f="parts_list"]').addEventListener('change', (e) => { void this.send('manual.layout_page', { step: number(), parts_list: (e.target as HTMLInputElement).checked }); });
    per.addEventListener('change', () => { void this.send('manual.layout_page', { step: number(), per_page: Number(per.value) }); });
    q(r, '[data-f="up"]').addEventListener('click', () => { if (number() > 1) void this.send('manual.layout_reorder', { step: number(), to: number() - 1 }); });
    q(r, '[data-f="down"]').addEventListener('click', () => { void this.send('manual.layout_reorder', { step: number(), to: number() + 1 }); });
    r.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types.includes(DRAG)) return;
      e.preventDefault();
      r.classList.add('ui-man-lay-drop');
    });
    r.addEventListener('dragleave', (e) => { if (!r.contains(e.relatedTarget as Node | null)) r.classList.remove('ui-man-lay-drop'); });
    r.addEventListener('drop', (e) => {
      r.classList.remove('ui-man-lay-drop');
      const ids = (e.dataTransfer?.getData(DRAG) ?? '').split(' ').filter(Boolean);
      if (!ids.length) return;
      e.preventDefault();
      void this.send('manual.layout_move', { ids, to: number() });
    });
    return r;
  }

  private fillStep(r: HTMLElement, s: LayoutStep, count: number): void {
    r.dataset.number = String(s.number);
    setText(q(r, '.ui-man-lay-num'), fill(T.step, { n: s.number }));
    q<HTMLInputElement>(r, '[data-f="break"]').checked = s.break;
    q<HTMLInputElement>(r, '[data-f="parts_list"]').checked = s.parts_list;
    q<HTMLSelectElement>(r, 'select').value = String(s.per_page ?? 0);
    setDisabled(q<HTMLButtonElement>(r, '[data-f="up"]'), s.number <= 1);
    setDisabled(q<HTMLButtonElement>(r, '[data-f="down"]'), s.number >= count);
    patchList(q(r, '.ui-man-lay-parts'), s.parts, { key: (p) => p.id, create: () => this.chip(), update: (node, p) => this.fillChip(node, p) });
  }

  private chip(): HTMLElement {
    const c = el<HTMLButtonElement>(`<button class="ui-man-chip" type="button" draggable="true" aria-pressed="false"><span class="ui-man-chip-swatch"></span><span class="ui-man-chip-name"></span><span class="ui-man-chip-mark">${icon('explode')}</span></button>`);
    c.addEventListener('click', () => {
      const id = c.dataset.key ?? '';
      if (this.chosen.has(id)) this.chosen.delete(id);
      else this.chosen.add(id);
      this.paintChoice();
    });
    c.addEventListener('dragstart', (e) => {
      const id = c.dataset.key ?? '';
      const ids = this.chosen.has(id) ? [...this.chosen] : [id];
      e.dataTransfer?.setData(DRAG, ids.join(' '));
      if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
    });
    return c;
  }

  private fillChip(c: HTMLElement, p: Part): void {
    c.style.setProperty('--chip-colour', p.colourValue ?? 'transparent');
    setText(q(c, '.ui-man-chip-name'), p.description);
    const axis = p.exploded ? (typeof p.exploded.axis === 'string' ? T.axes[p.exploded.axis] ?? p.exploded.axis : p.exploded.axis.join(' ')) : '';
    setTitle(c, p.exploded ? `${p.description} · ${p.number} · ${T.exploded} ${axis}${p.exploded.distance ? ` ${p.exploded.distance}` : ''}` : `${p.description} · ${p.number}`);
    setClass(c, 'ui-man-chip-out', Boolean(p.exploded));
    setClass(c, 'ui-man-chip-sub', p.submodel);
  }

  private subRow(): HTMLElement {
    const r = el(`<div class="ui-man-lay-sub"><label class="ui-man-switch"><input type="checkbox"><span class="ui-man-lay-subname"></span></label>` +
      `<label class="ui-man-lay-at"><span>${T.at}</span><select class="ui-input"></select></label></div>`);
    const box = q<HTMLInputElement>(r, 'input');
    const at = q<HTMLSelectElement>(r, 'select');
    box.addEventListener('change', () => { void this.send('manual.layout_callout', { name: r.dataset.key ?? '', on: box.checked }); });
    at.addEventListener('change', () => { void this.send('manual.layout_callout', { name: r.dataset.key ?? '', on: box.checked, at: Number(at.value) }); });
    return r;
  }

  private fillSub(r: HTMLElement, c: Callout, count: number): void {
    setText(q(r, '.ui-man-lay-subname'), `${c.title || c.submodel} · ${T.ownPages}`);
    q<HTMLInputElement>(r, 'input').checked = c.on;
    const at = q<HTMLSelectElement>(r, 'select');
    while (at.options.length > count) at.options[at.options.length - 1]?.remove();
    if (at.options.length < count) options(at, Array.from({ length: count - at.options.length }, (_, i): [string, string] => [String(at.options.length + i + 1), String(at.options.length + i + 1)]));
    at.value = String(c.at ?? 1);
  }
}
