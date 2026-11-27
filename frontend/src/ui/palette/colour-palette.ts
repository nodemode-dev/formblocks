import { patchList, setAttr, setClass, setHidden, setText } from '../dom';
import { layoutRow, layoutSections, readMetrics, type Section } from './colour-layout';
import { GROUPS, grouped, HUES, hueSample, matches, pushRecent, type Filter } from './colour-model';
import { debounce } from './latest';
import { StateBox } from './state-box';
import { WORDS } from './strings';
import { createSwatch, cssColour, describe, fillSwatch } from './swatch';
import { SwatchKeys } from './swatch-keys';
import { isNoLibrary, readColours, type Colour, type ColourDeps, type ColourPalette } from './types';
import './colour-palette.css';

const RETRY_MS = 3000;
const NO_LIBRARY_POLL_MS = 5000;
const TYPE_PAUSE_MS = 80;

interface Strip { root: HTMLElement; list: HTMLElement; empty: HTMLElement }

export function createColourPalette(host: HTMLElement, deps: ColourDeps): ColourPalette {
  let table: Colour[] = [];
  const byCode = new Map<number, Colour>();
  let current = -1;
  let recent: number[] = [];
  let filter: Filter = { hue: '', text: '' };
  let loaded: 'loading' | 'ready' | 'nolibrary' | 'failed' = 'loading';
  let timer = 0;
  let gone = false;

  const root = document.createElement('section');
  root.className = 'cp-root';
  root.setAttribute('aria-label', WORDS.colours.region);
  root.innerHTML = `<div class="cp-current"><span class="cp-swatch cp-current-chip" aria-hidden="true"><span class="cp-chip"></span></span>`
    + `<div class="cp-current-text"><div class="cp-current-label"></div><div class="cp-current-name"></div><div class="cp-current-code"></div></div></div>`
    + `<div class="cp-info"></div>`
    + `<div class="cp-filter"><input class="ui-input cp-search" type="search" spellcheck="false" autocomplete="off"><div class="cp-hues" role="radiogroup"></div></div>`;
  const currentChip = root.querySelector('.cp-current-chip') as HTMLElement;
  const currentName = root.querySelector('.cp-current-name') as HTMLElement;
  const currentCode = root.querySelector('.cp-current-code') as HTMLElement;
  setText(root.querySelector('.cp-current-label'), WORDS.colours.current);
  const info = root.querySelector('.cp-info') as HTMLElement;
  const field = root.querySelector('.cp-search') as HTMLInputElement;
  field.placeholder = WORDS.colours.search;
  field.setAttribute('aria-label', WORDS.colours.search);
  field.maxLength = 200;
  const hues = root.querySelector('.cp-hues') as HTMLElement;
  hues.setAttribute('aria-label', WORDS.colours.hues);

  const recentStrip = strip(WORDS.colours.recent, WORDS.colours.recentEmpty);
  const favouriteStrip = strip(WORDS.colours.favourites, WORDS.colours.favouritesEmpty);

  const stage = document.createElement('div');
  stage.className = 'pal-stage cp-stage';
  const scroller = document.createElement('div');
  scroller.className = 'pal-scroller cp-scroll';
  const canvas = document.createElement('div');
  canvas.className = 'cp-canvas';
  scroller.appendChild(canvas);
  const sections = new Map<string, { root: HTMLElement; head: HTMLElement; grid: HTMLElement }>();
  for (const g of GROUPS) {
    const section = document.createElement('section');
    section.className = 'cp-group';
    section.hidden = true;
    const head = document.createElement('h3');
    head.className = 'cp-group-head';
    head.textContent = WORDS.colours.groups[g] ?? g;
    const grid = document.createElement('div');
    grid.className = 'cp-grid';
    section.append(head, grid);
    canvas.appendChild(section);
    sections.set(g, { root: section, head, grid });
  }
  const state = new StateBox();
  stage.append(scroller, state.node);
  const probe = document.createElement('div');
  probe.className = 'cp-probe';
  probe.setAttribute('aria-hidden', 'true');
  root.append(recentStrip.root, favouriteStrip.root, stage, probe);
  const sizer = new ResizeObserver(() => layout());

  function layout(): void {
    const m = readMetrics(probe);
    const shownSections: Section[] = [];
    for (const [, s] of sections) {
      shownSections.push({ head: s.head, items: (Array.from(s.grid.children) as HTMLElement[]).filter((n) => !n.hidden) });
    }
    layoutSections(canvas, shownSections, m);
    layoutRow(recentStrip.list, m);
    layoutRow(favouriteStrip.list, m);
  }
  host.appendChild(root);

  const hueButtons = new Map<string, HTMLButtonElement>();
  for (const hue of ['', ...HUES]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = hue ? 'cp-hue' : 'cp-hue cp-hue-all';
    btn.setAttribute('role', 'radio');
    const name = hue ? WORDS.colours.hue[hue] ?? hue : WORDS.colours.allHues;
    btn.setAttribute('aria-label', name);
    btn.title = name;
    if (!hue) btn.textContent = WORDS.colours.allHues;
    else btn.innerHTML = '<span class="cp-hue-dot"></span>';
    btn.addEventListener('click', () => setFilter({ ...filter, hue: filter.hue === hue ? '' : hue }));
    hueButtons.set(hue, btn);
    hues.appendChild(btn);
  }

  const keys = [new SwatchKeys(recentStrip.list), new SwatchKeys(favouriteStrip.list), new SwatchKeys(scroller)];

  function strip(label: string, empty: string): Strip {
    const node = document.createElement('div');
    node.className = 'cp-strip';
    const head = document.createElement('div');
    head.className = 'cp-strip-head';
    head.textContent = label;
    const list = document.createElement('div');
    list.className = 'cp-strip-list';
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', label);
    const note = document.createElement('div');
    note.className = 'cp-strip-empty';
    note.textContent = empty;
    node.append(head, list, note);
    return { root: node, list, empty: note };
  }

  function stand(code: number): Colour {
    return byCode.get(code) ?? { code, name: '', label: WORDS.colours.unknown(code), value: '', edge: '', alpha: 255, finish: '', group: 'solid', hue: '', favourite: false };
  }

  function patchSwatches(box: HTMLElement, colours: Colour[]): void {
    patchList(box, colours, {
      key: (c) => String(c.code),
      create: () => createSwatch(),
      update: (node, c) => fillSwatch(node, c, c.code === current),
    });
  }

  function paintCurrent(): void {
    const colour = stand(current);
    const chip = currentChip.firstElementChild as HTMLElement;
    const value = current >= 0 ? cssColour(colour) : '';
    if (chip.style.getPropertyValue('--cp-c') !== value) chip.style.setProperty('--cp-c', value);
    if (currentChip.dataset.group !== colour.group) currentChip.dataset.group = colour.group;
    setClass(currentChip, 'is-see-through', colour.alpha < 255);
    setText(currentName, current >= 0 ? colour.label : '');
    setText(currentCode, current >= 0 ? WORDS.colours.number(current) : '');
  }

  function paintStrips(): void {
    patchSwatches(recentStrip.list, recent.map(stand));
    setHidden(recentStrip.empty, recent.length > 0);
    const favourites = table.filter((c) => c.favourite);
    patchSwatches(favouriteStrip.list, favourites);
    setHidden(favouriteStrip.empty, favourites.length > 0 || loaded !== 'ready');
    layout();
  }

  function paintGroups(): void {
    for (const [g, list] of grouped(table)) {
      const section = sections.get(g);
      if (section) patchSwatches(section.grid, list);
    }
    applyFilter();
  }

  function applyFilter(): void {
    let shown = 0;
    for (const [, section] of sections) {
      let inSection = 0;
      for (const node of Array.from(section.grid.children) as HTMLElement[]) {
        const colour = byCode.get(Number(node.dataset.code));
        const on = !!colour && matches(colour, filter);
        setHidden(node, !on);
        if (on) inSection += 1;
      }
      setHidden(section.root, inSection === 0);
      shown += inSection;
    }
    for (const [hue, btn] of hueButtons) {
      const on = filter.hue === hue;
      setAttr(btn, 'aria-checked', on ? 'true' : 'false');
      setClass(btn, 'is-on', on);
      const dot = btn.firstElementChild as HTMLElement | null;
      const sample = hue ? hueSample(table, hue) : null;
      const value = sample ? cssColour(sample) : '';
      if (dot && dot.style.getPropertyValue('--cp-c') !== value) dot.style.setProperty('--cp-c', value);
    }
    if (loaded === 'loading') state.show({ title: WORDS.colours.loading, note: '', tone: 'busy' });
    else if (loaded === 'nolibrary') state.show({ title: WORDS.colours.noLibrary, note: WORDS.colours.noLibraryNote });
    else if (loaded === 'failed') state.show({ title: WORDS.colours.failed, note: WORDS.state.failedNote, tone: 'warn' });
    else if (shown === 0) state.show({ title: WORDS.colours.noMatch, note: WORDS.colours.noMatchNote });
    else state.show(null);
    layout();
    settleKeys();
  }

  function settleKeys(): void {
    const mark = (box: HTMLElement): HTMLElement | null => box.querySelector<HTMLElement>(`.cp-swatch[data-code="${current}"]`);
    keys[0]?.settle(mark(recentStrip.list));
    keys[1]?.settle(mark(favouriteStrip.list));
    keys[2]?.settle(mark(scroller));
  }

  function setFilter(next: Filter): void {
    filter = next;
    applyFilter();
  }

  function showInfo(code: number | null): void {
    const text = code === null ? (current >= 0 ? describe(stand(current)) : WORDS.colours.infoEmpty) : describe(stand(code));
    setText(info, text);
    setAttr(info, 'title', text);
  }

  async function load(): Promise<void> {
    try {
      const colours = readColours(await deps.get('/api/colours'));
      if (gone) return;
      table = colours;
      byCode.clear();
      for (const c of colours) byCode.set(c.code, c);
      loaded = 'ready';
    } catch (err) {
      if (gone) return;
      loaded = isNoLibrary(err) ? 'nolibrary' : 'failed';
      timer = window.setTimeout(() => { timer = 0; void load(); }, loaded === 'nolibrary' ? NO_LIBRARY_POLL_MS : RETRY_MS);
    }
    paintCurrent();
    paintStrips();
    paintGroups();
    showInfo(null);
  }

  const typed = debounce((text: string) => setFilter({ ...filter, text }), TYPE_PAUSE_MS);
  field.addEventListener('input', () => typed(field.value));
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && field.value) {
      event.preventDefault();
      event.stopPropagation();
      field.value = '';
      typed.cancel();
      setFilter({ ...filter, text: '' });
    }
  });

  root.addEventListener('click', (event) => {
    const sw = (event.target as HTMLElement).closest<HTMLElement>('button.cp-swatch');
    if (!sw || !root.contains(sw)) return;
    const code = Number(sw.dataset.code);
    if (Number.isFinite(code)) deps.onChoose(code);
  });

  const over = (event: Event): void => {
    const sw = (event.target as HTMLElement).closest<HTMLElement>('button.cp-swatch');
    if (sw) showInfo(Number(sw.dataset.code));
  };
  root.addEventListener('mouseover', over);
  root.addEventListener('focusin', over);
  root.addEventListener('mouseleave', () => showInfo(null));
  root.addEventListener('focusout', (event) => {
    if (!root.contains(event.relatedTarget as Node | null)) showInfo(null);
  });

  paintCurrent();
  paintStrips();
  applyFilter();
  showInfo(null);
  sizer.observe(scroller);
  void load();

  return {
    setCurrent(code: number): void {
      if (!Number.isFinite(code)) return;
      const changed = code !== current;
      current = code;
      if (changed) recent = pushRecent(recent, code);
      paintCurrent();
      paintStrips();
      for (const [, section] of sections) {
        for (const node of Array.from(section.grid.children) as HTMLElement[]) {
          const on = Number(node.dataset.code) === code;
          setClass(node, 'is-current', on);
          setAttr(node, 'aria-pressed', on ? 'true' : 'false');
        }
      }
      settleKeys();
      showInfo(null);
    },
    dispose(): void {
      gone = true;
      if (timer) window.clearTimeout(timer);
      typed.cancel();
      sizer.disconnect();
      root.remove();
    },
  };
}
