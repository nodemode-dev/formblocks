import { patchList, setAttr, setClass, setHidden, setText, store, stored } from '../dom';
import { roving, settleRoving } from '../roving';
import { openRowMenu } from '../row-menu';
import { glyph } from './glyphs';
import { columns, layoutSections, readMetrics, type Section } from './colour-layout';
import { finishOf, GROUPS, grouped, HUES, hueSample, matches, pushRecent, type Filter } from './colour-model';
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

const QUICK = ['recent', 'used', 'favourites'] as const;
type Quick = typeof QUICK[number];
const QUICK_KEY = 'formblocks.colourRow';

export function createColourPalette(host: HTMLElement, deps: ColourDeps): ColourPalette {
  let table: Colour[] = [];
  const byCode = new Map<number, Colour>();
  let current = -1;
  let recent: number[] = [];
  let used: number[] = [];
  let favourites: number[] | null = null;
  let quick: Quick = QUICK.find((q) => q === stored(QUICK_KEY)) ?? 'recent';
  let filter: Filter = { hue: '', text: '' };
  let loaded: 'loading' | 'ready' | 'nolibrary' | 'failed' = 'loading';
  let timer = 0;
  let gone = false;

  const root = document.createElement('section');
  root.className = 'cp-root';
  root.setAttribute('aria-label', WORDS.colours.region);
  root.innerHTML = `<div class="cp-current" role="group"><span class="cp-swatch cp-current-chip" aria-hidden="true"><span class="cp-chip"></span></span>`
    + `<div class="cp-current-text"><div class="cp-current-name"></div><div class="cp-info" aria-live="polite"></div></div></div>`
    + `<div class="cp-filter"><input class="ui-input cp-search" type="search" spellcheck="false" autocomplete="off"><div class="cp-hues" role="radiogroup"></div></div>`;
  const currentChip = root.querySelector('.cp-current-chip') as HTMLElement;
  const currentName = root.querySelector('.cp-current-name') as HTMLElement;
  (root.querySelector('.cp-current') as HTMLElement).setAttribute('aria-label', WORDS.colours.current);
  const info = root.querySelector('.cp-info') as HTMLElement;
  const field = root.querySelector('.cp-search') as HTMLInputElement;
  field.placeholder = WORDS.colours.search;
  field.setAttribute('aria-label', WORDS.colours.search);
  field.maxLength = 200;
  const hues = root.querySelector('.cp-hues') as HTMLElement;
  hues.setAttribute('aria-label', WORDS.colours.hues);

  const stage = document.createElement('div');
  stage.className = 'pal-stage cp-stage';
  const scroller = document.createElement('div');
  scroller.className = 'pal-scroller cp-scroll';
  const canvas = document.createElement('div');
  canvas.className = 'cp-canvas';
  scroller.appendChild(canvas);
  const sections = new Map<string, { root: HTMLElement; head: HTMLElement; grid: HTMLElement }>();
  const quickTabs = new Map<Quick, HTMLButtonElement>();
  const quickNote = document.createElement('span');
  quickNote.className = 'cp-quick-note';
  for (const g of ['quick', ...GROUPS]) {
    const section = document.createElement('section');
    section.className = 'cp-group';
    section.hidden = true;
    const head = document.createElement(g === 'quick' ? 'div' : 'h3');
    head.className = 'cp-group-head';
    const grid = document.createElement('div');
    grid.className = 'cp-grid';
    grid.setAttribute('role', 'group');
    if (g === 'quick') {
      head.classList.add('cp-quick-head');
      head.setAttribute('role', 'radiogroup');
      head.setAttribute('aria-label', WORDS.colours.quick);
      for (const q of QUICK) {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'cp-quick-tab';
        tab.dataset.quick = q;
        tab.setAttribute('role', 'radio');
        tab.textContent = WORDS.colours.quickNames[q];
        tab.title = WORDS.colours.quickHints[q];
        head.appendChild(tab);
        quickTabs.set(q, tab);
      }
      if (deps.favourites) {
        const io = deps.favourites;
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'cp-quick-tab cp-quick-more';
        more.title = WORDS.colours.backup;
        more.setAttribute('aria-label', WORDS.colours.backup);
        more.setAttribute('aria-haspopup', 'menu');
        more.innerHTML = glyph('more');
        more.addEventListener('click', () => {
          const r = more.getBoundingClientRect();
          openRowMenu([
            { id: 'export', label: WORDS.colours.exportItem, icon: 'save', hint: WORDS.colours.exportHint, enabled: starred().length > 0, run: () => io.exportFile() },
            { id: 'import', label: WORDS.colours.importItem, icon: 'open', hint: WORDS.colours.importHint, run: () => io.importFile() },
          ], { x: r.right, y: r.bottom, end: true }, more, WORDS.colours.backup);
        });
        head.appendChild(more);
      }
    } else {
      head.textContent = WORDS.colours.groups[g] ?? g;
      grid.setAttribute('aria-label', head.textContent);
    }
    section.append(head, grid);
    if (g === 'quick') section.append(quickNote);
    canvas.appendChild(section);
    sections.set(g, { root: section, head, grid });
  }
  const state = new StateBox();
  stage.append(scroller, state.node);
  const probe = document.createElement('div');
  probe.className = 'cp-probe';
  probe.setAttribute('aria-hidden', 'true');
  root.append(stage, probe);
  const sizer = new ResizeObserver(() => layout());

  function layout(): void {
    const m = readMetrics(probe);
    const cols = columns(canvas, m);
    const shownSections: Section[] = [];
    for (const [g, s] of sections) {
      const children = Array.from(s.grid.children) as HTMLElement[];
      if (g === 'quick') {
        const most = quick === 'favourites' ? children.length : cols;
        children.forEach((n, i) => setHidden(n, i >= most));
        setHidden(quickNote, children.length > 0);
        const items = children.length ? children.slice(0, most) : [quickNote];
        shownSections.push({ head: s.head, items: s.root.hidden ? [] : items, rows: s.root.hidden ? 0 : 1 });
        continue;
      }
      shownSections.push({ head: s.head, items: s.root.hidden ? [] : children.filter((n) => !n.hidden) });
    }
    layoutSections(canvas, shownSections, m);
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

  roving(hues, () => [...hueButtons.values()], (btn) => {
    const hue = [...hueButtons].find(([, b]) => b === btn)?.[0];
    if (hue !== undefined && hue !== filter.hue) setFilter({ ...filter, hue });
  }, false);

  const keys = new SwatchKeys(scroller);

  function stand(code: number): Colour {
    return byCode.get(code) ?? { code, name: '', label: WORDS.colours.unknown(code), value: '', edge: '', alpha: 255, finish: '', group: 'solid', hue: '', favourite: false };
  }

  function starred(): number[] {
    return favourites ?? table.filter((c) => c.favourite).map((c) => c.code);
  }

  function isStarred(code: number): boolean {
    return favourites ? favourites.includes(code) : !!byCode.get(code)?.favourite;
  }

  function markStar(node: HTMLElement): void {
    const on = isStarred(Number(node.dataset.code));
    setClass(node, 'is-starred', on);
    const tip = node.title.replace(WORDS.colours.starredTip, '');
    if (node.title !== tip + (on ? WORDS.colours.starredTip : '')) node.title = tip + (on ? WORDS.colours.starredTip : '');
  }

  function patchSwatches(box: HTMLElement, colours: Colour[]): void {
    patchList(box, colours, {
      key: (c) => String(c.code),
      create: () => createSwatch(),
      update: (node, c) => { fillSwatch(node, c, c.code === current); markStar(node); },
    });
  }

  function paintCurrent(): void {
    const colour = stand(current);
    const chip = currentChip.firstElementChild as HTMLElement;
    const value = current >= 0 ? cssColour(colour) : '';
    if (chip.style.getPropertyValue('--cp-c') !== value) chip.style.setProperty('--cp-c', value);
    if (currentChip.dataset.group !== colour.group) currentChip.dataset.group = colour.group;
    setClass(currentChip, 'is-see-through', colour.alpha < 255);
    setText(currentName, current >= 0 ? `${colour.label} · ${WORDS.colours.number(current)}` : '');
  }

  function paintStrips(): void {
    const grid = sections.get('quick')?.grid;
    const codes = quick === 'used' ? used : quick === 'favourites' ? starred() : recent;
    if (grid) patchSwatches(grid, codes.map(stand));
    for (const [q, tab] of quickTabs) {
      setAttr(tab, 'aria-checked', q === quick ? 'true' : 'false');
      setClass(tab, 'is-on', q === quick);
      tab.tabIndex = q === quick ? 0 : -1;
    }
    setText(quickNote, WORDS.colours.quickEmpty[quick]);
    for (const node of Array.from(scroller.querySelectorAll<HTMLElement>('.cp-swatch'))) markStar(node);
    applyFilter();
  }

  function setQuick(next: Quick): void {
    if (next === quick) return;
    quick = next;
    store(QUICK_KEY, next);
    paintStrips();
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
    for (const [g, section] of sections) {
      const own = g === 'quick';
      let inSection = 0;
      for (const node of Array.from(section.grid.children) as HTMLElement[]) {
        const colour = byCode.get(Number(node.dataset.code));
        const on = own || (!!colour && matches(colour, filter));
        setHidden(node, !on);
        if (on) inSection += 1;
      }
      setHidden(section.root, loaded !== 'ready' || (inSection === 0 && !own));
      if (!own) shown += inSection;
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
    settleRoving([...hueButtons.values()], hueButtons.get(filter.hue));
    if (loaded === 'loading') state.show({ title: WORDS.colours.loading, note: '', tone: 'busy' });
    else if (loaded === 'nolibrary') state.show({ title: WORDS.colours.noLibrary, note: WORDS.colours.noLibraryNote });
    else if (loaded === 'failed') state.show({ title: WORDS.colours.failed, note: WORDS.state.failedNote, tone: 'warn' });
    else if (shown === 0) state.show({ title: WORDS.colours.noMatch, note: WORDS.colours.noMatchNote });
    else state.show(null);
    layout();
    settleKeys();
  }

  function settleKeys(): void {
    keys.settle(scroller.querySelector<HTMLElement>(`.cp-swatch[data-code="${current}"]`));
  }

  function setFilter(next: Filter): void {
    filter = next;
    applyFilter();
    scroller.scrollTop = 0;
  }

  function showInfo(code: number | null): void {
    const mine = stand(current);
    const text = code !== null ? describe(stand(code)) : current >= 0 ? WORDS.colours.detail(mine.value, WORDS.colours.finish(finishOf(mine))) : WORDS.colours.infoEmpty;
    setText(info, text);
    setAttr(info, 'title', text);
  }

  async function load(): Promise<void> {
    try {
      const colours = readColours(await deps.get('/api/colours'));
      const kept = await deps.get('/api/settings').then((a) => a?.settings?.recent_colours, () => null);
      if (gone) return;
      if (Array.isArray(kept)) {
        const codes = kept.filter((n: unknown): n is number => typeof n === 'number');
        recent = current >= 0 ? pushRecent(codes, current) : codes;
      }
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
    const tab = (event.target as HTMLElement).closest<HTMLElement>('.cp-quick-tab[data-quick]');
    if (tab) { setQuick(QUICK.find((q) => q === tab.dataset.quick) ?? quick); return; }
    const sw = (event.target as HTMLElement).closest<HTMLElement>('button.cp-swatch');
    if (!sw || !root.contains(sw)) return;
    const code = Number(sw.dataset.code);
    if (Number.isFinite(code)) deps.onChoose(code);
  });

  const starAt = (target: EventTarget | null): boolean => {
    const sw = (target as HTMLElement | null)?.closest<HTMLElement>('button.cp-swatch');
    const code = Number(sw?.dataset.code);
    if (!sw || !Number.isFinite(code)) return false;
    deps.onStar(code);
    return true;
  };
  root.addEventListener('contextmenu', (event) => { if (starAt(event.target)) event.preventDefault(); });
  root.addEventListener('keydown', (event) => {
    const tab = (event.target as HTMLElement).closest<HTMLElement>('.cp-quick-tab[data-quick]');
    if (tab && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      const at = QUICK.indexOf(quick) + (event.key === 'ArrowRight' ? 1 : -1);
      setQuick(QUICK[(at + QUICK.length) % QUICK.length] ?? quick);
      quickTabs.get(quick)?.focus();
      return;
    }
    if (event.key.toLowerCase() === 's' && !event.ctrlKey && !event.metaKey && !event.altKey && starAt(event.target)) {
      event.preventDefault();
      event.stopPropagation();
    }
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
    setUsed(codes: number[]): void {
      if (codes.join() === used.join()) return;
      used = codes.slice();
      if (quick === 'used') paintStrips();
    },
    setFavourites(codes: number[]): void {
      if (favourites && codes.join() === favourites.join()) return;
      favourites = codes.slice();
      paintStrips();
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
