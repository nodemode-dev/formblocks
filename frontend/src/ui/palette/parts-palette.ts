import { notice, noticeError } from '../notice';
import { setAttr, setClass, setHidden } from '../dom';
import { openRowMenu, patchRowMenu, type RowAction } from '../row-menu';
import { CategoryList } from './category-list';
import { createHead, fillHead, type Row } from './folder-head';
import { askFolderName } from './folder-name';
import { gridAction } from './grid-keys';
import { debounce, Latest } from './latest';
import { ListTabs, type ListName } from './list-tabs';
import { PartDetails } from './part-details';
import { PartInfoLine } from './part-info';
import { PaletteSettings, type PrefKey } from './prefs';
import { SearchBox } from './search-box';
import { NameSource, SearchSource, SectionSource, type Query, type Source } from './source';
import { StateBox, type StateWords } from './state-box';
import { WORDS } from './strings';
import { Thumbs } from './thumbs';
import { createTile, fillTile, PART_DRAG_TYPE } from './tile';
import { readCategories, readLibrary, isNoLibrary, type CarryZone, type Category, type LibraryState, type PartsDeps, type PartsPalette } from './types';
import { ViewBar, type ThumbSize } from './view-bar';
import { WindowGrid } from './window-grid';
import './parts-palette.css';

const TYPE_PAUSE_MS = 120;
const RETRY_MS = 3000;
const INDEX_POLL_MS = 1500;

type Library = 'unknown' | 'missing' | 'indexing' | 'ready' | 'failed';
type Scroll = 'top' | 'restore' | 'stay';

const LIST_PARAM: Record<ListName, Query['list']> = { categories: '', favourites: 'favourites', recent: 'recent', build: '', hidden: 'hidden' };
const LIST_PREF: Record<ListName, PrefKey | null> = { categories: null, favourites: 'favourite_parts', recent: 'recent_parts', build: null, hidden: 'hidden_parts' };
const FAVOURITE_DRAG_TYPE = 'application/x-formblocks-favourite';
const FOLDER_DRAG_TYPE = 'application/x-formblocks-folder';
const F = WORDS.folders;

type Drop = { folder: string | null; before: string | null } | { beforeFolder: string | null };

export function createPartsPalette(host: HTMLElement, deps: PartsDeps): PartsPalette {
  const root = document.createElement('section');
  root.className = 'pp-root';
  root.dataset.size = 'medium';
  root.setAttribute('aria-label', WORDS.parts.region);

  const details = new PartDetails((path) => deps.get(path));
  const prefs = new PaletteSettings({ get: (p) => deps.get(p), put: (p, b) => deps.put(p, b) });
  const info = new PartInfoLine(details);
  const state = new StateBox();
  const latestCats = new Latest();

  let list: ListName = 'categories';
  let category = '';
  let text = '';
  let printed = false;
  let library: Library = 'unknown';
  let categories: Category[] | null = null;
  let categoriesFailed = false;
  let source: Source | null = null;
  let pending: Source | null = null;
  let active = 0;
  let thumbPx = 64;
  let timer = 0;
  let gone = false;
  let rows: Row[] | null = null;
  let headPx = 28;
  let dropAt = -1;
  let dragging: { part: string } | { folder: string } | null = null;
  const sectionRows = new WeakMap<Source, Row[]>();
  const scrolls = new Map<string, number>();

  const search = new SearchBox({
    input: (value) => typed(value),
    down: () => enterResults(),
    enter: () => {
      typed.flush();
      if (showingCategories()) enterResults();
      else choose(active);
    },
  });
  const tabs = new ListTabs((name) => switchList(name));
  const bar = new ViewBar({
    back: () => openCategory(''),
    hidden: () => {
      const next: ListName = list === 'hidden' ? 'categories' : 'hidden';
      tabs.set(next);
      switchList(next);
    },
    restoreAll: () => prefs.restoreAll(),
    favourites: (from) => {
      const r = from.getBoundingClientRect();
      openRowMenu(barActions(), { x: r.left, y: r.bottom }, from, F.menu);
    },
    printed: (on) => {
      printed = on;
      void loadCategories();
      requery('top');
    },
    undo: () => { prefs.undo(); },
    shows: (from) => {
      const r = from.getBoundingClientRect();
      openRowMenu(showActions(from), { x: r.right, y: r.bottom, end: true }, from, WORDS.parts.shows);
    },
    size: (size) => setSize(size),
  });

  function showActions(from: HTMLButtonElement): RowAction[] {
    const now = prefs.shows();
    const flip = (key: 'buttons' | 'names') => (): void => {
      prefs.setShow(key, !prefs.shows()[key]);
      patchRowMenu(from, () => showActions(from));
    };
    return [
      { id: 'buttons', label: WORDS.parts.showButtons, icon: 'eyeOff', hint: WORDS.parts.showButtonsHint, on: now.buttons, stays: true, run: flip('buttons') },
      { id: 'names', label: WORDS.parts.showNames, icon: 'rename', hint: WORDS.parts.showNamesHint, on: now.names, stays: true, run: flip('names') },
    ];
  }

  function paintShows(): void {
    const now = prefs.shows();
    const names = now.names ? 'on' : 'off';
    root.dataset.buttons = now.buttons ? 'on' : 'off';
    if (root.dataset.names === names) return;
    root.dataset.names = names;
    measure();
  }

  function paintUndo(): void {
    const last = prefs.undoable();
    bar.setUndo(last ? WORDS.parts.undoWhat[last.what](last.name) : null);
  }
  const cats = new CategoryList({
    open: (name) => openCategory(name),
    star: (name) => prefs.toggleCategoryStar(name),
    reorder: (names) => prefs.setCategoryOrder(names),
    leave: () => search.focus(),
  }, deps.thumbnail);

  const head = document.createElement('div');
  head.className = 'pp-head';
  head.append(search.node, tabs.node, bar.node);

  const stage = document.createElement('div');
  stage.className = 'pal-stage pp-stage';
  const scroller = document.createElement('div');
  scroller.className = 'pal-scroller pp-grid';
  scroller.tabIndex = 0;
  scroller.setAttribute('role', 'listbox');
  scroller.setAttribute('aria-label', WORDS.parts.results);
  const canvas = document.createElement('div');
  canvas.className = 'pal-canvas';
  scroller.appendChild(canvas);
  stage.append(cats.node, scroller, state.node);

  const probe = document.createElement('div');
  probe.className = 'pp-probe';
  probe.setAttribute('aria-hidden', 'true');
  probe.innerHTML = '<div class="pp-probe-thumb"></div>';
  const headProbe = document.createElement('div');
  headProbe.className = 'pp-head-probe';
  headProbe.setAttribute('aria-hidden', 'true');

  root.append(head, stage, info.node, probe, headProbe);
  host.appendChild(root);

  const thumbs = new Thumbs(deps.thumbnail, scroller);
  const grid = new WindowGrid(scroller, canvas, {
    key: (i) => {
      const row = rows?.[i];
      if (row && row.kind !== 'part') return row.kind === 'folder' ? `f:${row.folder.id}` : 'f:';
      const hit = source?.at(i);
      return hit ? `p:${hit.name.toLowerCase()}` : `#${i}`;
    },
    create: () => {
      const node = createTile();
      thumbs.watch(node);
      return node;
    },
    createHead,
    fill: (node, i) => {
      const row = rows?.[i];
      if (row && row.kind !== 'part') {
        fillHead(node, row, i === active && document.activeElement === scroller, i === dropAt);
        return;
      }
      setClass(node, 'is-drop', i === dropAt);
      const hit = source?.at(i) ?? null;
      fillTile(node, hit, {
        favourite: hit ? prefs.has('favourite_parts', hit.name) : false,
        pinned: hit ? prefs.has('pinned_parts', hit.name) : false,
        recentList: list === 'recent',
        hidden: hit ? prefs.has('hidden_parts', hit.name) : false,
        active: i === active && document.activeElement === scroller,
        hiddenList: list === 'hidden',
      });
      if (hit && !hit.missing) thumbs.assign(node, hit.name, thumbPx);
      else thumbs.release(node);
    },
    release: (node) => thumbs.release(node),
    range: (from, to) => source?.ensure(from, to),
  });

  const typed = debounce((value: string) => {
    if (value.trim() === text.trim()) {
      text = value;
      return;
    }
    text = value;
    requery('top');
  }, TYPE_PAUSE_MS);

  function viewKey(): string {
    return `${list}|${category}|${text.trim() ? 'q' : ''}`;
  }

  function showingCategories(): boolean {
    return list === 'categories' && !category && !text.trim();
  }

  function query(): Query {
    return { text: text.trim(), category: list === 'categories' ? category : '', list: LIST_PARAM[list], printed };
  }

  function makeSource(): Source | null {
    if (showingCategories()) return null;
    if (list === 'build') {
      const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
      return new NameSource((deps.build?.names() ?? []).filter((n) => words.every((w) => n.toLowerCase().includes(w))), details);
    }
    if (sectioned()) {
      const made = buildRows();
      const names: string[] = [];
      const slots = made.map((r) => (r.kind === 'part' ? names.push(r.name) - 1 : -1));
      const next = new SectionSource(slots, new NameSource(names, details));
      sectionRows.set(next, made);
      return next;
    }
    const pref = LIST_PREF[list];
    if (pref && !text.trim()) return new NameSource(list === 'recent' ? prefs.recent() : [...prefs.list(pref)], details);
    return new SearchSource((p) => deps.get(p), query());
  }

  function sectioned(): boolean {
    return list === 'favourites' && !text.trim() && prefs.folderList().length > 0;
  }

  function buildRows(): Row[] {
    const out: Row[] = [];
    for (const folder of prefs.folderList()) {
      out.push({ kind: 'folder', folder, count: folder.parts.length });
      if (folder.open) for (const name of folder.parts) out.push({ kind: 'part', name, folder: folder.id });
    }
    const loose = prefs.rootFavourites();
    out.push({ kind: 'root', count: loose.length });
    for (const name of loose) out.push({ kind: 'part', name, folder: null });
    return out;
  }

  function headIndices(): number[] | null {
    if (!rows) return null;
    const heads: number[] = [];
    rows.forEach((r, i) => { if (r.kind !== 'part') heads.push(i); });
    return heads;
  }

  function keepScroll(): void {
    scrolls.set(viewKey(), showingCategories() ? cats.node.scrollTop : scroller.scrollTop);
  }

  function requery(scroll: Scroll): void {
    pending?.dispose();
    pending = null;
    const next = library === 'ready' ? makeSource() : null;
    if (!next) {
      adopt(null, scroll);
      return;
    }
    if (next.state() !== 'loading' || !source) {
      adopt(next, scroll);
      return;
    }
    pending = next;
    next.onChange(() => {
      if (pending !== next) return;
      pending = null;
      adopt(next, scroll);
    });
  }

  function adopt(next: Source | null, scroll: Scroll): void {
    if (source !== next) source?.dispose();
    source = next;
    rows = next ? sectionRows.get(next) ?? null : null;
    grid.setHeads(headIndices(), headPx);
    setHidden(cats.node, !showingCategories());
    setHidden(scroller, showingCategories());
    if (scroll !== 'stay' || !next || active >= next.total()) active = 0;
    if (next) {
      next.onChange(() => {
        if (source !== next) return;
        grid.setCount(next.total());
        grid.refill();
        grid.schedule();
        paint();
      });
      grid.setCount(next.total());
    } else {
      grid.setCount(0);
    }
    if (scroll !== 'stay') {
      info.clear();
      grid.render();
      const top = scroll === 'top' ? 0 : scrolls.get(viewKey()) ?? 0;
      if (showingCategories()) cats.node.scrollTop = top;
      else scroller.scrollTop = top;
    }
    grid.render();
    grid.refill();
    paint();
  }

  function words(): StateWords | null {
    if (library === 'missing') return { title: WORDS.state.noLibrary, note: WORDS.state.noLibraryNote };
    if (library === 'indexing') return { title: WORDS.state.indexing, note: WORDS.state.indexingNote, tone: 'busy' };
    if (library === 'failed') return { title: WORDS.state.failed, note: WORDS.state.failedNote, tone: 'warn' };
    if (library === 'unknown') return { title: WORDS.state.loading, note: '', tone: 'busy' };
    if (showingCategories()) {
      if (categories === null) return categoriesFailed ? { title: WORDS.state.failed, note: WORDS.state.failedNote, tone: 'warn' } : { title: WORDS.state.loading, note: '', tone: 'busy' };
      return categories.length ? null : { title: WORDS.state.noCategories, note: WORDS.state.noCategoriesNote };
    }
    if (!source) return { title: WORDS.state.loading, note: '', tone: 'busy' };
    const st = source.state();
    if (st === 'loading') return { title: WORDS.state.loading, note: '', tone: 'busy' };
    if (st === 'nolibrary') return { title: WORDS.state.noLibrary, note: WORDS.state.noLibraryNote };
    if (st === 'failed') return { title: WORDS.state.failed, note: WORDS.state.failedNote, tone: 'warn' };
    if (source.total() > 0) return null;
    if (text.trim()) return { title: WORDS.state.noMatch, note: WORDS.state.noMatchNote };
    if (list === 'favourites') return { title: WORDS.state.noFavourites, note: WORDS.state.noFavouritesNote };
    if (list === 'recent') return { title: WORDS.state.noRecent, note: WORDS.state.noRecentNote };
    if (list === 'build') return { title: WORDS.state.noBuild, note: WORDS.state.noBuildNote };
    if (list === 'hidden') return { title: WORDS.state.noHidden, note: WORDS.state.noHiddenNote };
    return { title: WORDS.state.noMatch, note: WORDS.state.noMatchNote };
  }

  function label(): string {
    if (library !== 'ready') return '';
    if (showingCategories()) return categories ? WORDS.parts.categoryCount(categories.length) : '';
    const total = source && source.state() === 'ready' ? source.total() : null;
    if (total === null) return '';
    if (rows) return WORDS.parts.count(rows.reduce((n, r) => n + (r.kind === 'part' ? 0 : r.count), 0));
    if (list === 'categories' && category) return WORDS.parts.inCategory(category, total);
    return WORDS.parts.count(total);
  }

  function paint(): void {
    const onCats = showingCategories();
    setHidden(cats.node, !onCats);
    setHidden(scroller, onCats);
    state.show(words());
    bar.setBack(list === 'categories' && category !== '');
    bar.setRestore(list === 'hidden' && prefs.list('hidden_parts').length > 0);
    bar.setFavourites(list === 'favourites');
    bar.setLabel(label());
    bar.setHidden(prefs.list('hidden_parts').length > 0 || list === 'hidden', list === 'hidden');
    const node = grid.nodeAt(active);
    setAttr(scroller, 'aria-activedescendant', node && document.activeElement === scroller ? node.id : '');
  }

  function switchList(name: ListName): void {
    keepScroll();
    list = name;
    requery('restore');
  }

  function openCategory(name: string): void {
    keepScroll();
    category = name;
    if (text) {
      text = '';
      search.set('');
    }
    requery('restore');
    if (name) scroller.focus({ preventScroll: true });
    else cats.focus();
  }

  function enterResults(): void {
    if (showingCategories()) {
      if (cats.count()) cats.focus();
      return;
    }
    if (!source || source.total() === 0) return;
    scroller.focus({ preventScroll: true });
    moveTo(Math.min(active, source.total() - 1));
  }

  function moveTo(index: number): void {
    active = index;
    grid.reveal(index);
    grid.refill();
    paint();
    const hit = source?.at(index);
    if (hit) info.show(hit.name);
  }

  function choose(index: number): void {
    const hit = source?.at(index);
    if (!hit || hit.missing) return;
    deps.onChoose(hit.movedTo || hit.name);
  }

  function toggleHide(index: number): void {
    const hit = source?.at(index);
    if (!hit) return;
    prefs.setHidden(hit.name, !(list === 'hidden' || prefs.has('hidden_parts', hit.name)));
  }

  function indexOf(target: EventTarget | null): number {
    const tile = (target as HTMLElement | null)?.closest<HTMLElement>('.pp-tile, .pp-fold');
    const n = Number(tile?.dataset.index);
    return tile && Number.isFinite(n) ? n : -1;
  }

  function setSize(size: ThumbSize): void {
    root.dataset.size = size;
    bar.setSize(size);
    measure();
  }

  function measure(): void {
    const thumb = probe.firstElementChild as HTMLElement;
    const gap = parseFloat(getComputedStyle(probe).marginRight) || 0;
    thumbPx = Math.round(thumb.offsetWidth * Math.min(2, window.devicePixelRatio || 1));
    headPx = headProbe.offsetHeight || headPx;
    grid.setHeads(headIndices(), headPx);
    grid.setBox({ minWidth: probe.offsetWidth, height: probe.offsetHeight, gap });
    grid.render();
    grid.refill();
  }

  async function loadLibrary(): Promise<void> {
    let lib: LibraryState;
    try {
      lib = readLibrary(await deps.get('/api/library/status'));
    } catch {
      library = 'failed';
      paint();
      later(RETRY_MS);
      return;
    }
    const was = library;
    library = !lib.found ? 'missing' : lib.ready ? 'ready' : 'indexing';
    if (library === 'indexing') later(INDEX_POLL_MS);
    if (library === 'missing') later(INDEX_POLL_MS * 4);
    if (library === 'ready' && was !== 'ready') {
      await loadCategories();
      requery('restore');
    }
    paint();
  }

  async function loadCategories(): Promise<void> {
    if (library !== 'ready') return;
    const ticket = latestCats.begin();
    try {
      const raw = await deps.get(`/api/parts/categories${printed ? '?include_printed=true' : ''}`);
      if (!latestCats.current(ticket) || gone) return;
      categories = readCategories(raw);
      categoriesFailed = false;
      cats.set(categories);
    } catch (err) {
      if (!latestCats.current(ticket) || gone) return;
      if (isNoLibrary(err)) library = 'missing';
      else categoriesFailed = categories === null;
      if (categoriesFailed) later(RETRY_MS);
    }
    paint();
  }

  function later(ms: number): void {
    if (timer || gone) return;
    timer = window.setTimeout(() => {
      timer = 0;
      if (!gone) refresh();
    }, ms);
  }

  function refresh(): void {
    details.forget();
    void prefs.load().catch(() => undefined);
    void (async () => {
      const was = library;
      await loadLibrary();
      if (was === 'ready' && library === 'ready') {
        await loadCategories();
        requery('stay');
      }
    })();
  }

  deps.build?.onChange(() => {
    if (list === 'build') requery('stay');
  });

  prefs.on((changed, saved) => {
    if (changed.has('show')) paintShows();
    if (changed.has('undo')) paintUndo();
    grid.refill();
    const pref = LIST_PREF[list];
    if (saved) {
      if (changed.has('category_order') || changed.has('starred_categories')) void loadCategories();
      const searchedList = pref !== null && changed.has(pref) && text.trim() !== '';
      if (searchedList || (changed.has('hidden_parts') && list !== 'hidden')) requery('stay');
    } else if (pref && (changed.has(pref) || (list === 'recent' && changed.has('pinned_parts')) || (list === 'favourites' && changed.has('favourite_folders'))) && !text.trim()) {
      requery('stay');
    }
    paint();
  });

  deps.onSettings?.((values) => prefs.take(values));

  function partAt(index: number): string | null {
    const row = rows?.[index];
    if (row) return row.kind === 'part' ? row.name : null;
    const hit = source?.at(index);
    return hit ? hit.name : null;
  }

  function folderRow(index: number): Extract<Row, { kind: 'folder' }> | null {
    const row = rows?.[index];
    return row && row.kind === 'folder' ? row : null;
  }

  async function newFolder(part?: string): Promise<void> {
    const name = await askFolderName(false);
    if (!name || gone) return;
    prefs.addFolder(name, part);
  }

  async function renameFolder(id: string): Promise<void> {
    const folder = prefs.folderList().find((f) => f.id === id);
    if (!folder) return;
    const name = await askFolderName(true, folder.name);
    if (!name || gone || name === folder.name) return;
    prefs.renameFolder(id, name);
  }

  function deleteFolder(id: string): void {
    const folder = prefs.folderList().find((f) => f.id === id);
    if (!folder) return;
    prefs.deleteFolder(id);
    notice(F.deleted(folder.name, folder.parts.length), 'ok');
  }

  function barActions(): RowAction[] {
    const out: RowAction[] = [{ id: 'new', label: F.newFolder, icon: 'folder', hint: F.newFolderHint, run: () => { void newFolder(); } }];
    if (deps.favourites) {
      const io = deps.favourites;
      out.push(
        { id: 'export', label: F.exportItem, icon: 'save', hint: F.exportHint, run: () => io.exportFile() },
        { id: 'import', label: F.importItem, icon: 'open', hint: F.importHint, run: () => io.importFile() },
      );
    }
    return out;
  }

  function folderActions(id: string): RowAction[] {
    const all = prefs.folderList();
    const at = all.findIndex((f) => f.id === id);
    return [
      { id: 'rename', label: F.renameItem, icon: 'rename', run: () => { void renameFolder(id); } },
      { id: 'up', label: F.moveUp, icon: 'chevronUp', enabled: at > 0, run: () => prefs.moveFolder(id, all[at - 1]?.id ?? null) },
      { id: 'down', label: F.moveDown, icon: 'chevronDown', enabled: at >= 0 && at < all.length - 1, run: () => prefs.moveFolder(id, all[at + 2]?.id ?? null) },
      { id: 'delete', label: F.deleteItem, icon: 'delete', hint: F.deleteHint, run: () => deleteFolder(id) },
    ];
  }

  function partActions(name: string): RowAction[] {
    const home = prefs.folderOf(name);
    const out: RowAction[] = prefs.folderList()
      .filter((f) => f.id !== home?.id)
      .map((f) => ({ id: `to:${f.id}`, label: F.moveTo(f.name), icon: 'folder', run: () => prefs.placePart(name, f.id, null) }));
    if (home) out.push({ id: 'out', label: F.takeOut(home.name), icon: 'folder', hint: F.takeOutHint, run: () => prefs.placePart(name, null, null) });
    out.push(
      { id: 'new', label: F.newWithPart, icon: 'add', run: () => { void newFolder(name); } },
      { id: 'unstar', label: F.unstar, icon: 'star', run: () => prefs.toggleFavourite(name) },
    );
    return out;
  }

  function openMenuAt(index: number, at: { x: number; y: number }, from: HTMLElement): boolean {
    const folder = folderRow(index);
    if (folder) {
      openRowMenu(folderActions(folder.folder.id), at, from, F.folderMenu(folder.folder.name));
      return true;
    }
    const name = partAt(index);
    if (!name || !prefs.has('favourite_parts', name)) return false;
    openRowMenu(partActions(name), at, from, F.partMenu(name));
    return true;
  }

  function dropFor(index: number): Drop | null {
    if (!dragging || !rows || index < 0) return null;
    const row = rows[index];
    if (!row) return null;
    if ('folder' in dragging) {
      if (row.kind === 'folder') return row.folder.id === dragging.folder ? null : { beforeFolder: row.folder.id };
      return row.kind === 'root' ? { beforeFolder: null } : null;
    }
    if (row.kind === 'folder') return { folder: row.folder.id, before: null };
    if (row.kind === 'root') return { folder: null, before: null };
    return row.name.toLowerCase() === dragging.part.toLowerCase() ? null : { folder: row.folder, before: row.name };
  }

  function showDrop(index: number): void {
    if (index === dropAt) return;
    dropAt = index;
    grid.refill();
  }

  function endDrag(): void {
    dragging = null;
    for (const node of scroller.querySelectorAll('.is-dragging')) node.classList.remove('is-dragging');
    showDrop(-1);
  }

  function filingZone(name: string): CarryZone {
    const target = (at: Element | null): Drop | null => {
      dragging = { part: name };
      const index = at ? indexOf(at) : -1;
      const drop = dropFor(index);
      showDrop(drop ? index : -1);
      return drop;
    };
    return {
      node: scroller,
      over: (at) => {
        if (at) return target(at) !== null;
        endDrag();
        return false;
      },
      drop: (at) => {
        const drop = target(at);
        endDrag();
        if (drop && 'folder' in drop) prefs.placePart(name, drop.folder, drop.before);
      },
    };
  }

  scroller.addEventListener('dragover', (event) => {
    if (!dragging || !event.dataTransfer) return;
    const index = indexOf(event.target);
    if (!dropFor(index)) {
      showDrop(-1);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    showDrop(index);
  });

  scroller.addEventListener('dragleave', (event) => {
    if (!scroller.contains(event.relatedTarget as Node | null)) showDrop(-1);
  });

  scroller.addEventListener('drop', (event) => {
    const drop = dropFor(indexOf(event.target));
    const moving = dragging;
    endDrag();
    if (!drop || !moving) return;
    event.preventDefault();
    if ('beforeFolder' in drop) {
      if ('folder' in moving) prefs.moveFolder(moving.folder, drop.beforeFolder);
    } else if ('part' in moving) {
      prefs.placePart(moving.part, drop.folder, drop.before);
    }
  });

  scroller.addEventListener('dragend', () => endDrag());

  scroller.addEventListener('contextmenu', (event) => {
    const index = indexOf(event.target);
    const node = index >= 0 ? grid.nodeAt(index) : null;
    if (!node || !openMenuAt(index, { x: event.clientX, y: event.clientY }, scroller)) return;
    event.preventDefault();
    active = index;
    grid.refill();
    paint();
  });

  scroller.addEventListener('click', (event) => {
    const index = indexOf(event.target);
    if (index < 0) return;
    const row = rows?.[index];
    if (row && row.kind !== 'part') {
      active = index;
      const btn = (event.target as HTMLElement).closest<HTMLElement>('.pp-fold-btn');
      if (btn && row.kind === 'folder') {
        const r = btn.getBoundingClientRect();
        openRowMenu(folderActions(row.folder.id), { x: r.left, y: r.bottom }, scroller, F.folderMenu(row.folder.name));
      } else if (row.kind === 'folder') {
        prefs.setFolderOpen(row.folder.id, !row.folder.open);
      }
      grid.refill();
      paint();
      return;
    }
    const hit = source?.at(index);
    if (!hit) return;
    active = index;
    const el = event.target as HTMLElement;
    if (el.closest('.pp-star')) prefs.toggleFavourite(hit.name);
    else if (el.closest('.pp-pin')) prefs.togglePin(hit.name);
    else if (el.closest('.pp-hide')) toggleHide(index);
    else choose(index);
    grid.refill();
    paint();
  });

  scroller.addEventListener('mouseover', (event) => {
    const index = indexOf(event.target);
    const hit = index >= 0 ? source?.at(index) : null;
    if (hit) info.show(hit.name);
  });

  scroller.addEventListener('mouseleave', () => {
    const hit = document.activeElement === scroller ? source?.at(active) : null;
    if (hit) info.show(hit.name);
    else info.clear();
  });

  scroller.addEventListener('dragstart', (event) => {
    const index = indexOf(event.target);
    const row = rows?.[index];
    const node = index >= 0 ? grid.nodeAt(index) : null;
    if (row && row.kind === 'folder' && event.dataTransfer) {
      dragging = { folder: row.folder.id };
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData(FOLDER_DRAG_TYPE, row.folder.id);
      node?.classList.add('is-dragging');
      return;
    }
    const hit = index >= 0 ? source?.at(index) : null;
    if (!hit || hit.missing || !event.dataTransfer) {
      event.preventDefault();
      return;
    }
    const filing = row?.kind === 'part';
    if (node && deps.onCarry?.(hit.movedTo || hit.name, node, filing ? filingZone(row.name) : undefined)) {
      event.preventDefault();
      return;
    }
    if (filing) {
      dragging = { part: row.name };
      event.dataTransfer.setData(FAVOURITE_DRAG_TYPE, row.name);
      node?.classList.add('is-dragging');
    }
    const part = hit.movedTo || hit.name;
    event.dataTransfer.effectAllowed = filing ? 'copyMove' : 'copy';
    event.dataTransfer.setData(PART_DRAG_TYPE, part);
    event.dataTransfer.setData('text/plain', part);
  });

  scroller.addEventListener('focus', () => {
    grid.refill();
    paint();
    const hit = source?.at(active);
    if (hit) info.show(hit.name);
  });

  scroller.addEventListener('blur', () => {
    grid.refill();
    paint();
  });

  scroller.addEventListener('keydown', (event) => {
    if (!source) return;
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      const node = grid.nodeAt(active);
      if (!node) return;
      const r = node.getBoundingClientRect();
      if (openMenuAt(active, { x: r.left, y: r.bottom }, scroller)) event.preventDefault();
      return;
    }
    const action = gridAction(event, active, source.total(), grid.columns(), grid.rowsInView());
    if (!action) return;
    event.preventDefault();
    const rowsBy = { ArrowDown: 1, ArrowUp: -1, PageDown: grid.rowsInView(), PageUp: -grid.rowsInView() }[event.key];
    if (rows && rowsBy !== undefined && 'move' in action) {
      const to = grid.vertical(active, rowsBy);
      if (to === active && event.key === 'ArrowUp') search.focus();
      else moveTo(to < 0 ? action.move : to);
      return;
    }
    const folder = folderRow(active);
    if ('move' in action) moveTo(action.move);
    else if ('choose' in action && folder) prefs.setFolderOpen(folder.folder.id, !folder.folder.open);
    else if ('choose' in action) choose(active);
    else if ('search' in action) search.focus();
    else if ('star' in action) {
      const hit = source.at(active);
      if (hit) prefs.toggleFavourite(hit.name);
    } else if ('pin' in action) {
      const hit = source.at(active);
      if (hit && !hit.missing) prefs.togglePin(hit.name);
    } else if ('hide' in action) toggleHide(active);
  });

  const onSlash = (event: KeyboardEvent): void => {
    if (event.key !== '/' || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const t = event.target as HTMLElement | null;
    if (t && (t.isContentEditable || t.closest('input, textarea, select, [contenteditable="true"]'))) return;
    if (!root.isConnected || root.closest('[hidden]')) return;
    event.preventDefault();
    focusSearch();
  };
  document.addEventListener('keydown', onSlash);

  function focusSearch(): void {
    search.focus();
  }

  bar.setPrinted(false);
  bar.setSize('medium');
  measure();
  paint();
  prefs.load().catch((err) => { if (!isNoLibrary(err)) noticeError(err); });
  void loadLibrary();

  return {
    refresh,
    focusSearch,
    dispose(): void {
      gone = true;
      if (timer) window.clearTimeout(timer);
      typed.cancel();
      document.removeEventListener('keydown', onSlash);
      source?.dispose();
      pending?.dispose();
      grid.dispose();
      thumbs.dispose();
      cats.dispose();
      root.remove();
    },
  };
}
