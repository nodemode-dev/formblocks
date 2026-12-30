import type { SurfaceSpec } from '../../view/surface';
import { surfacePort } from '../../view/surface-hub';
import { mobile } from '../android';
import { docStore } from '../doc-store';
import { el, escapeHtml, q, setAttr, setClass, setDisabled, setHidden, setText } from '../dom';
import { icon } from '../icons';
import { MT } from '../material-strings';
import { gridAction } from '../palette/grid-keys';
import { WindowGrid } from '../palette/window-grid';
import { panelRow, segmented, selectField, sliderField, type Control } from '../panel-parts';
import { runCommand } from '../run';
import { onSceneUi, scene, setScene } from '../scene/store';
import { fill } from '../strings';
import { find, library, nameOf, noPicture, picture, YOURS, type Library, type Preset } from './library';
import { openMaker } from './maker';
import { chosenParts, putMaterial, sharedMaterial } from './put';

export type Target = 'parts' | 'floor';

const STUD = 20;
const TILE = { minWidth: 84, height: 112, gap: 6 };
const FLOORS = ['none', 'plain', 'checker'];

/** The library as a panel over the view: it stays open while parts are chosen, and a press puts a material on at once. */
export class MaterialPanel {
  readonly node: HTMLElement;
  private target: Target = 'parts';
  private lib: Library | null = null;
  private shown: Preset[] = [];
  private at = 0;
  private token = 0;
  private readonly field: HTMLInputElement;
  private readonly list: HTMLElement;
  private readonly told: HTMLElement;
  private readonly trouble: HTMLElement;
  private readonly now: HTMLElement;
  private readonly off: HTMLButtonElement;
  private readonly grid: WindowGrid;
  private readonly aim: Control<Target>;
  private readonly shelf: ReturnType<typeof selectField<string>>;
  private readonly size: Control<number>;
  private readonly tint: Control<number>;
  private readonly depth: Control<number>;
  private readonly rows: Record<'tint' | 'depth', HTMLElement>;

  constructor() {
    this.node = el(`<section class="ui-build-panel ui-mat-panel" role="dialog" aria-label="${escapeHtml(MT.title)}" hidden>
<header class="ui-build-head"><h3>${escapeHtml(MT.title)}</h3><button type="button" class="ui-icon-btn" data-close aria-label="${escapeHtml(MT.close)}" title="${escapeHtml(MT.close)}">${icon('close')}</button></header>
<div class="ui-mat-now"><span class="ui-mat-name" data-no-i18n></span><button type="button" class="ui-btn ui-mat-off" title="${escapeHtml(MT.offHint)}">${escapeHtml(MT.off)}</button></div>
<div class="ui-mat-sliders"></div>
<div class="ui-mat-find"><input class="ui-input" type="search" spellcheck="false" autocomplete="off" maxlength="120" placeholder="${escapeHtml(MT.search)}" aria-label="${escapeHtml(MT.search)}"></div>
<p class="ui-note ui-mat-told" aria-live="polite"></p>
<div class="ui-mat-shelf"><div class="pal-scroller ui-mat-scroll" role="listbox" aria-label="${escapeHtml(MT.title)}" tabindex="0"><div class="pal-canvas"></div></div>
<div class="ui-mat-trouble" hidden><p class="ui-note"></p><button type="button" class="ui-btn">${escapeHtml(MT.again)}</button></div></div>
<button type="button" class="ui-btn ui-mat-maker" title="${escapeHtml(MT.makerHint)}">${icon('material')}<span>${escapeHtml(MT.maker)}</span></button></section>`);
    this.now = q(this.node, '.ui-mat-name');
    this.off = q<HTMLButtonElement>(this.node, '.ui-mat-off');
    this.told = q(this.node, '.ui-mat-told');
    this.field = q<HTMLInputElement>(this.node, '.ui-mat-find .ui-input');
    this.list = q(this.node, '.ui-mat-scroll');
    this.trouble = q(this.node, '.ui-mat-trouble');
    this.aim = segmented<Target>({ label: MT.target, value: 'parts', options: (['parts', 'floor'] as const).map((value) => ({ value, label: MT.targets[value] ?? value })), onChange: (v) => this.aimAt(v) });
    q(this.node, '.ui-build-head').after(this.aim.node);
    this.shelf = selectField<string>({ label: MT.shelf, value: '', options: [{ value: '', label: MT.all }], onChange: () => this.search(true) });
    q(this.node, '.ui-mat-find').append(this.shelf.node);
    const slider = (label: string, min: number, max: number, step: number, first: number, unit: string, build: (v: number) => Partial<SurfaceSpec>, typeMax = max): Control<number> =>
      sliderField({ label, min, max, step, typeMin: min, typeMax, value: first, first, unit, onInput: (v) => this.preview(build(v)), onChange: (v) => this.lay(build(v)) });
    this.size = slider(MT.size, 0.5, 40, 0.5, 4, MT.studs, (v) => ({ size: v * STUD }), 1000);
    this.tint = slider(MT.tint, 0, 100, 1, 0, '%', (tint) => ({ tint }));
    this.depth = slider(MT.depth, 0, 300, 5, 100, '%', (depth) => ({ depth }));
    const sliders = q(this.node, '.ui-mat-sliders');
    const tint = panelRow(MT.tint, this.tint).node;
    const depth = panelRow(MT.depth, this.depth);
    depth.node.title = MT.depthNote;
    this.rows = { tint, depth: depth.node };
    sliders.append(panelRow(MT.size, this.size).node, tint, depth.node);
    this.grid = new WindowGrid(this.list, q(this.list, '.pal-canvas'), {
      key: (i) => this.shown[i]?.id ?? '',
      create: () => el('<button class="ui-mat-tile" type="button" role="option" tabindex="-1"><span class="ui-mat-pic"></span><span class="ui-mat-label" data-no-i18n translate="no"></span></button>'),
      fill: (node, i) => this.tile(node, i),
      release: (node) => { if (node.dataset.id) noPicture(node.dataset.id); delete node.dataset.id; },
      range: () => undefined,
    });
    this.grid.setBox(TILE);
    this.listen();
    docStore.onChange(() => { if (this.open) this.paint(); });
    onSceneUi(() => { if (this.open) this.paint(); });
  }

  get open(): boolean { return !this.node.hidden; }

  show(target: Target): void {
    this.target = target;
    this.aim.set(target);
    setHidden(this.node, false);
    surfacePort()?.choosing(true);
    this.paint();
    void this.load();
    if (!matchMedia('(pointer: coarse)').matches) this.field.focus({ preventScroll: true });
  }

  hide(): void {
    if (!this.open) return;
    setHidden(this.node, true);
    surfacePort()?.choosing(false);
  }

  private listen(): void {
    this.node.addEventListener('click', (e) => {
      const at = e.target as HTMLElement;
      if (at.closest('[data-close]')) this.hide();
      const id = at.closest<HTMLElement>('.ui-mat-tile')?.dataset.id;
      if (id) this.choose(id);
    });
    this.node.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); this.hide(); }
    });
    this.field.addEventListener('input', () => this.search(true));
    this.field.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'Enter') return;
      e.preventDefault();
      this.list.focus();
      this.move(0);
    });
    this.list.addEventListener('keydown', (e) => {
      const act = gridAction(e, this.at, this.shown.length, this.grid.columns(), this.grid.rowsInView());
      if (!act) return;
      if ('move' in act) this.move(act.move);
      else if ('choose' in act) { const id = this.shown[this.at]?.id; if (id) this.choose(id); }
      else if ('search' in act) this.field.focus();
      else return;
      e.preventDefault();
    });
    this.off.addEventListener('click', () => {
      if (this.target === 'floor') void setScene({ floor: 'none' });
      else { const ids = docStore.state.selection.slice(); if (ids.length) void runCommand('material.clear', { ids }); }
    });
    q(this.trouble, 'button').addEventListener('click', () => { void this.load(); });
    const maker = q<HTMLButtonElement>(this.node, '.ui-mat-maker');
    if (mobile()) { setDisabled(maker, true); maker.title = MT.makerMobile; }
    maker.addEventListener('click', openMaker);
  }

  /** Reads the list, or reads it again after a preset of the person's own changed; what is shown stays until then. */
  async load(): Promise<void> {
    setHidden(this.trouble, true);
    try {
      const lib = await library();
      if (lib === this.lib) return;
      this.lib = lib;
      const yours = lib.presets.some((p) => p.shelf === YOURS);
      this.shelf.setOptions([{ value: '', label: MT.all }, ...(yours ? [{ value: YOURS, label: MT.yours }] : []), ...lib.shelves.map((s) => ({ value: s.name, label: `${MT.shelves[s.name] ?? s.name} (${s.count})` }))]);
      this.search(false);
    } catch {
      setText(q(this.trouble, 'p'), MT.failed);
      setHidden(this.trouble, this.lib !== null);
    }
  }

  private search(toTop: boolean): void {
    if (!this.lib) return;
    this.shown = find(this.lib, this.field.value, this.shelf.value());
    this.at = Math.max(0, this.shown.findIndex((p) => p.id === this.current()?.id));
    if (toTop) { this.list.scrollTop = 0; this.at = 0; }
    this.grid.setCount(this.shown.length);
    this.grid.render();
    if (!toTop && this.at) this.grid.reveal(this.at);
    this.say();
  }

  private say(): void {
    const many = this.lib && !this.shown.length;
    const ready = this.target === 'floor' || docStore.state.selection.length > 0;
    setText(this.told, many ? MT.nothing : !ready ? MT.pick : fill(MT.found, { n: this.shown.length.toLocaleString() }));
  }

  private current(): SurfaceSpec | null | undefined {
    if (this.target === 'parts') return chosenParts().length ? sharedMaterial() : null;
    const s = scene().settings;
    return FLOORS.includes(s.floor) ? null : { id: s.floor, size: s.floor_size };
  }

  private tile(node: HTMLElement, i: number): void {
    const p = this.shown[i];
    if (!p) return;
    const pic = q(node, '.ui-mat-pic');
    if (node.dataset.id !== p.id) {
      if (node.dataset.id) noPicture(node.dataset.id);
      node.dataset.id = p.id;
      node.title = `${p.name} · ${p.about}`;
      setText(q(node, '.ui-mat-label'), p.name);
      pic.style.backgroundColor = p.colour;
      pic.style.backgroundImage = '';
      picture(p.id, (url) => { if (node.dataset.id === p.id) pic.style.backgroundImage = `url("${url}")`; });
    }
    const on = this.current()?.id === p.id;
    setClass(node, 'is-on', on);
    setAttr(node, 'aria-selected', String(on));
    setClass(node, 'is-at', i === this.at);
  }

  private move(to: number): void {
    this.at = Math.max(0, Math.min(this.shown.length - 1, to));
    this.grid.reveal(this.at);
    this.grid.refill();
  }

  private aimAt(target: Target): void {
    this.target = target;
    this.paint();
  }

  private choose(id: string): void {
    this.at = Math.max(0, this.shown.findIndex((p) => p.id === id));
    const mine = ++this.token;
    if (this.target === 'floor') {
      void surfacePort()?.load(id).then(() => { if (mine === this.token) void setScene({ floor: id }); });
      return;
    }
    if (!docStore.state.selection.length) { setText(this.told, MT.pick); return; }
    void surfacePort()?.load(id).then(() => { if (mine === this.token) void putMaterial(id); });
  }

  private preview(change: Partial<SurfaceSpec>): void {
    if (this.target === 'floor') {
      const was = this.current();
      if (was) surfacePort()?.preview(was, { ...was, ...change });
      return;
    }
    const seen = new Set<string>();
    for (const p of chosenParts()) {
      if (!p.material || seen.has(JSON.stringify(p.material))) continue;
      seen.add(JSON.stringify(p.material));
      surfacePort()?.preview(p.material, { ...p.material, ...change });
    }
  }

  private lay(change: Partial<SurfaceSpec>): void {
    if (this.target === 'floor') { if (change.size) void setScene({ floor_size: change.size }); return; }
    const ids = chosenParts().filter((p) => p.material).map((p) => p.id);
    if (ids.length) void runCommand('material.put', { ids, ...change });
  }

  private paint(): void {
    const now = this.current();
    setText(this.now, now ? nameOf(now.id) : now === null ? MT.none : MT.several);
    setClass(this.now, 'is-none', !now);
    const some = this.target === 'floor' ? scene().settings.floor !== 'none' : chosenParts().some((p) => p.material);
    setDisabled(this.off, !some);
    const first = now ?? chosenParts().find((p) => p.material)?.material ?? null;
    const live = this.target === 'floor' ? now !== null : some;
    for (const c of [this.size, this.tint, this.depth]) c.setDisabled(!live);
    this.size.set((first?.size ?? 80) / STUD);
    this.tint.set(first?.tint ?? 0);
    this.depth.set(first?.depth ?? 100);
    for (const row of Object.values(this.rows)) setClass(row, 'is-away', this.target === 'floor');
    this.grid.refill();
    this.say();
  }
}
