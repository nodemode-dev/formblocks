import '../styles/home.css';
import { api } from '../io/api';
import { baseName, recentFiles, type Recent } from '../io/recent';
import { viewExtras } from '../view/extras';
import { commands } from './commands';
import { docStore } from './doc-store';
import { onTabs, openTabs, showTab, tabName, type OpenTab } from './doc-tabs';
import { el, patchList, q, setAttr, setClass, setHidden, setText, setTitle, store, stored } from './dom';
import { blankTab, newModel, openModel } from './file-actions';
import { GD } from './guide-strings';
import { homeArt } from './home-art';
import { icon } from './icons';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { S } from './strings';

const T = S.home;
const THUMBS = 'formblocks.thumbs';
const AT_LAUNCH = 'formblocks.homeAtLaunch';
const THUMBS_MAX = 16;
const NAV_W = 'formblocks.homeNav';
const NAV_HIDDEN = 'formblocks.homeNavHidden';
const NAV_MIN = 180;
const NAV_MAX = 420;
const NAV_DEFAULT = 232;

const N = GD.home;
const RECENT_SHOWN = 8;

interface Starter { id: 'green32' | 'grey48' | 'plate16'; part: string; colour: number }
const STARTERS: Starter[] = [
  { id: 'green32', part: '3811', colour: 2 },
  { id: 'grey48', part: '4186', colour: 71 },
  { id: 'plate16', part: '91405', colour: 71 },
];

interface Card { key: string; name: string; meta: string; thumb: string | null; missing: boolean; run: () => void }

function thumbs(): Record<string, string> {
  try {
    const got = JSON.parse(stored(THUMBS) ?? '{}') as unknown;
    return got && typeof got === 'object' ? got as Record<string, string> : {};
  } catch {
    return {};
  }
}

function keepThumb(path: string, url: string): void {
  const all = thumbs();
  delete all[path];
  const next: Record<string, string> = { [path]: url };
  for (const [k, v] of Object.entries(all).slice(0, THUMBS_MAX - 1)) next[k] = v;
  try {
    store(THUMBS, JSON.stringify(next));
  } catch {
    return;
  }
}

const CARD = `<button class="ui-home-card" type="button"><span class="ui-home-card-pic"><img alt="" decoding="async" draggable="false" hidden><span class="ui-home-card-icon">${icon('brick')}</span></span><span class="ui-home-card-body"><span class="ui-home-card-name"></span><span class="ui-home-card-meta"></span></span></button>`;

function paintCard(node: HTMLElement, c: Card): void {
  const img = q<HTMLImageElement>(node, 'img');
  if (c.thumb) { if (img.getAttribute('src') !== c.thumb) img.src = c.thumb; }
  setHidden(img, !c.thumb);
  setHidden(q(node, '.ui-home-card-icon'), !!c.thumb);
  setText(q(node, '.ui-home-card-name'), c.name);
  setText(q(node, '.ui-home-card-meta'), c.meta);
  setTitle(node, c.meta ? `${c.name} · ${c.meta}` : c.name);
  setClass(node, 'is-missing', c.missing);
  node.dataset.key = c.key;
}

let home: HTMLElement | null = null;
let homeButton: HTMLElement | null = null;
let goOn: (() => void) | null = null;
const cards = new Map<string, Card>();
const watchers = new Set<() => void>();

export const homeOpen = (): boolean => !!home && !home.hidden;
export function onHome(fn: () => void): void { watchers.add(fn); }
const tell = (): void => { for (const fn of watchers) fn(); };

function folderOf(path: string): string {
  const parts = path.split(/[\\/]/);
  parts.pop();
  return parts.slice(-2).join('/');
}

async function start(s: Starter): Promise<void> {
  closeHome();
  if (!blankTab()) await runCommand('tabs.new');
  else await runCommand('model.new', { discard: true });
  await runCommand('part.place', { part: s.part, colour: s.colour, position: [0, 0, 0], snap: false });
}

function paintFirst(c: Card | undefined): void {
  if (!home) return;
  const node = q(home, '.ui-home-go');
  const open = openTabs().find((t) => t.active && (t.path || t.dirty || t.parts > 0));
  const thumb = open ? (open.path ? thumbs()[open.path] ?? null : null) : c?.thumb ?? null;
  const known = !!open || !!c;
  const img = q<HTMLImageElement>(node, 'img');
  if (thumb && img.getAttribute('src') !== thumb) img.src = thumb;
  setHidden(img, !thumb);
  setClass(node, 'is-first', !known);
  setText(q(node, '.ui-home-go-over'), known ? N.goOn : '');
  setText(q(node, '.ui-home-go-name'), open ? tabName(open) : c?.name ?? N.first);
  setText(q(node, '.ui-home-go-note'), open ? '' : c?.meta ?? N.firstNote);
  goOn = open ? closeHome : c ? c.run : () => { closeHome(); commands.run('help.guide'); };
}

function grid(host: HTMLElement, list: Card[]): void {
  for (const c of list) cards.set(c.key, c);
  patchList(host, list, { key: (c) => c.key, create: () => el(CARD), update: paintCard });
}

async function paintLists(): Promise<void> {
  if (!home) return;
  const shots = thumbs();
  let recent: Recent[] = [];
  try { recent = await recentFiles(); } catch { recent = []; }
  const recentCards = recent.map((r): Card => ({
    key: `recent:${r.path}`,
    name: baseName(r.path).replace(/\.(fblk|ldr|mpd|dat)$/i, ''),
    meta: r.exists ? folderOf(r.path) : T.missing,
    thumb: shots[r.path] ?? null,
    missing: !r.exists,
    run: () => { if (r.exists) { closeHome(); void openModel(r.path); } },
  }));
  paintFirst(recentCards.find((c) => !c.missing));
  grid(q(home, '[data-grid="recent"]'), recentCards.slice(0, RECENT_SHOWN));
  grid(q(home, '[data-grid="recent-all"]'), recentCards);
  setHidden(q(home, '[data-section="recent"]'), recentCards.length === 0);
  setAttr(home, 'data-ready', 'true');
  setHidden(q(home, '[data-empty="recent-all"]'), recentCards.length > 0);
  let examples: Array<{ name: string; path: string }> = [];
  try { examples = ((await api.run('model.examples', {})).result as { examples: Array<{ name: string; path: string }> }).examples; } catch { examples = []; }
  const exampleCards = examples.map((x): Card => ({ key: `example:${x.path}`, name: x.name, meta: T.fromLibrary, thumb: shots[x.path] ?? null, missing: false, run: () => { closeHome(); void openModel(x.path); } }));
  grid(q(home, '[data-grid="examples"]'), exampleCards);
  grid(q(home, '[data-grid="examples-all"]'), exampleCards);
  setHidden(q(home, '[data-section="examples"]'), exampleCards.length === 0);
  setHidden(q(home, '[data-empty="examples-all"]'), exampleCards.length > 0);
}

function paintOpen(list: OpenTab[]): void {
  if (!home) return;
  const box = q(home, '.ui-home-open-list');
  patchList(box, list, {
    key: (t) => t.id,
    create: () => el(`<button class="ui-home-nav-item" type="button">${icon('brick')}<span class="ui-home-open-name"></span><span class="ui-home-open-dot" aria-hidden="true"></span></button>`),
    update: (node, t) => {
      setText(q(node, '.ui-home-open-name'), tabName(t));
      setClass(node, 'is-dirty', t.dirty);
      setClass(node, 'is-on', t.active);
      node.dataset.tab = t.id;
    },
  });
}

function view(name: string): void {
  if (!home) return;
  for (const page of Array.from(home.querySelectorAll<HTMLElement>('[data-page]'))) setHidden(page, page.dataset.page !== name);
  q(home, '.ui-home-main').scrollTop = 0;
  for (const b of Array.from(home.querySelectorAll<HTMLElement>('.ui-home-nav [data-v]'))) setAttr(b, 'aria-current', b.dataset.v === name ? 'page' : 'false');
}

function greeting(): string {
  const h = new Date().getHours();
  return h < 5 ? T.evening : h < 12 ? T.morning : h < 18 ? T.afternoon : T.evening;
}

export function openHome(): void {
  if (!home) return;
  setText(q(home, '.ui-home-title'), greeting());
  view('start');
  void paintLists();
  setHidden(home, false);
  setClass(homeButton as HTMLElement, 'is-on', true);
  q<HTMLButtonElement>(home, '.ui-home-go').focus({ preventScroll: true });
  tell();
}

export function closeHome(): void {
  if (!home || home.hidden) return;
  setHidden(home, true);
  if (homeButton) setClass(homeButton, 'is-on', false);
  tell();
}

commands.add({ id: 'app.home', title: T.cmd.title, summary: T.cmd.summary, icon: 'home', group: S.group.window, keys: 'Mod+Shift+H', checked: homeOpen, run: () => { if (homeOpen()) closeHome(); else openHome(); } });

let thumbTimer = 0;
let shotFor = '';

function shoot(): void {
  window.clearTimeout(thumbTimer);
  const s = docStore.state;
  if (!s.path || s.dirty) return;
  const key = `${s.path}@${s.revision}`;
  if (key === shotFor) return;
  thumbTimer = window.setTimeout(() => {
    const x = viewExtras();
    const path = docStore.state.path;
    if (!x || !path || docStore.state.dirty) return;
    shotFor = key;
    void x.ready()
      .then(() => x.picture({ width: 320, height: 200, background: 'scene', ground: false, step: 'all', view: 'iso' }))
      .then((blob) => new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
      }))
      .then((url) => keepThumb(path, url))
      .catch(() => undefined);
  }, 1500);
}

function sidePanel(host: HTMLElement): void {
  const bar = q(host, '.ui-home-resizer');
  const hide = q<HTMLButtonElement>(host, '.ui-home-nav-hide');
  const show = q<HTMLButtonElement>(host, '.ui-home-nav-show');
  let width = Number(stored(NAV_W)) || NAV_DEFAULT;
  const paint = (px: number): void => {
    width = Math.round(Math.max(NAV_MIN, Math.min(NAV_MAX, px)));
    host.style.setProperty('--home-nav-w', `${width}px`);
    setAttr(bar, 'aria-valuenow', String(width));
  };
  const size = (px: number): void => { paint(px); store(NAV_W, String(width)); };
  const fold = (on: boolean): void => {
    setClass(host, 'is-nav-hidden', on);
    store(NAV_HIDDEN, on ? '1' : '0');
  };
  paint(width);
  setClass(host, 'is-nav-hidden', stored(NAV_HIDDEN) === '1');
  hide.addEventListener('click', () => { fold(true); show.focus(); });
  show.addEventListener('click', () => { fold(false); hide.focus(); });
  bar.addEventListener('dblclick', () => size(NAV_DEFAULT));
  bar.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    const from = width;
    setClass(bar, 'is-dragging', true);
    const move = (ev: PointerEvent): void => paint(from + ev.clientX - e.clientX);
    const up = (): void => {
      setClass(bar, 'is-dragging', false);
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', up);
      bar.removeEventListener('pointercancel', up);
      size(width);
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', up);
    bar.addEventListener('pointercancel', up);
  });
  bar.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 32 : 8;
    const to = e.key === 'ArrowRight' ? width + step : e.key === 'ArrowLeft' ? width - step : e.key === 'Home' ? NAV_MIN : e.key === 'End' ? NAV_MAX : e.key === 'Enter' ? NAV_DEFAULT : NaN;
    if (Number.isNaN(to)) return;
    e.preventDefault();
    e.stopPropagation();
    size(to);
  });
}

const MODEL_FILE =/\.(ldr|mpd|dat|fblk)$/i;

async function takeDrops(): Promise<void> {
  const { getCurrentWebview } = await import('@tauri-apps/api/webview');
  await getCurrentWebview().onDragDropEvent(async (e) => {
    const hero = home?.querySelector<HTMLElement>('.ui-home-choice[data-a="open"]');
    const p = e.payload;
    if (p.type === 'over' || p.type === 'enter') { if (hero) setClass(hero, 'is-over', true); return; }
    if (hero) setClass(hero, 'is-over', false);
    if (p.type !== 'drop') return;
    const paths = p.paths.filter((x) => MODEL_FILE.test(x));
    if (!paths.length) return;
    closeHome();
    for (const path of paths) await openModel(path);
  });
}

onShellMounted(({ hosts }) => {
  home = hosts.home;
  if ('__TAURI_INTERNALS__' in window) void takeDrops().catch(() => undefined);
  homeButton = hosts.doctabs.querySelector('.ui-doctab-home');
  const starters = STARTERS.map((s) => `<button class="ui-home-card ui-home-starter" type="button" data-starter="${s.id}"><span class="ui-home-card-pic is-starter is-${s.id}"></span><span class="ui-home-card-body"><span class="ui-home-card-name">${T.starters[s.id].name}</span><span class="ui-home-card-meta">${T.starters[s.id].meta}</span></span></button>`).join('');
  const choice = (act: string, glyph: string, name: string, note: string): string => `<button class="ui-home-choice" type="button" ${act}><span class="ui-home-choice-icon">${icon(glyph)}</span><span class="ui-home-choice-words"><span class="ui-home-choice-name">${name}</span><span class="ui-home-choice-note">${note}</span></span></button>`;
  const choices = [
    choice('data-a="new"', 'fileNew', T.newModel, N.newNote),
    choice('data-a="open"', 'open', T.openFile, '__TAURI_INTERNALS__' in window ? N.openDrop : N.openNote),
    choice('data-v="examples"', 'model3d', T.examples, N.examplesNote),
    choice('data-cmd="dock.toggle"', 'assistant', T.agent, N.agentNote),
  ].join('');
  home.innerHTML = `<nav class="ui-home-nav" aria-label="${T.nav}">
<div class="ui-home-brand"><img src="/mark.png" width="28" height="28" alt="" decoding="sync"><span class="ui-home-brand-text"><b>${S.app}</b><span>${T.by}</span></span></div>
<button class="ui-home-nav-item" type="button" data-v="start">${icon('home')}<span>${T.start}</span></button>
<button class="ui-home-nav-item" type="button" data-v="recent">${icon('open')}<span>${T.recent}</span></button>
<button class="ui-home-nav-item" type="button" data-v="examples">${icon('cube')}<span>${T.examples}</span></button>
<div class="ui-home-nav-sep"></div><div class="ui-home-nav-title">${T.openModels}</div><div class="ui-home-open-list"></div>
<div class="ui-home-nav-foot"><button class="ui-home-nav-item" type="button" data-cmd="prefs.open">${icon('gear')}<span>${T.prefs}</span></button></div>
</nav>
<div class="ui-home-resizer" role="separator" aria-orientation="vertical" aria-label="${T.resizeSide}" tabindex="0" aria-valuemin="${NAV_MIN}" aria-valuemax="${NAV_MAX}" title="${S.side.hint}"></div>
<button class="ui-home-nav-hide" type="button" title="${T.hideSide}" aria-label="${T.hideSide}">${icon('chevronLeft')}</button>
<button class="ui-home-nav-show" type="button" title="${T.showSide}" aria-label="${T.showSide}">${icon('chevronRight')}</button>
<div class="ui-home-main">
<div class="ui-home-backrow"><button class="ui-btn ui-home-back" type="button" data-a="back">${icon('prev')}<span>${T.back}</span></button></div>
<div data-page="start">
<div class="ui-home-head"><div><h1 class="ui-home-title"></h1><p class="ui-home-sub">${T.sub}</p></div></div>
<div class="ui-home-choices"><button class="ui-home-go" type="button"><span class="ui-home-go-pic"><img alt="" decoding="async" draggable="false" hidden><span class="ui-home-go-art">${homeArt()}</span></span><span class="ui-home-go-body"><span class="ui-home-go-words"><span class="ui-home-go-over"></span><span class="ui-home-go-name"></span><span class="ui-home-go-note"></span></span><span class="ui-home-go-arrow">${icon('next')}</span></span></button><div class="ui-home-more">${choices}</div></div>
<section class="ui-home-section" data-section="recent" hidden><div class="ui-home-section-head"><h2 class="ui-home-section-title">${T.recent}</h2><button class="ui-btn ui-btn-ghost" type="button" data-v="recent">${T.seeAll}</button></div><div class="ui-home-grid" data-grid="recent"></div></section>
<section class="ui-home-section"><div class="ui-home-section-head"><h2 class="ui-home-section-title">${N.plates}</h2></div><div class="ui-home-grid">${starters}</div></section>
<section class="ui-home-section" data-section="examples"><div class="ui-home-section-head"><h2 class="ui-home-section-title">${T.examples}</h2><span class="ui-note">${T.examplesNote}</span></div><div class="ui-home-grid" data-grid="examples"></div></section>
<label class="ui-home-launch"><input type="checkbox" data-a="launch"><span>${T.atLaunch}</span></label>
</div>
<div data-page="recent" hidden><div class="ui-home-head"><div><h1 class="ui-home-page-title">${T.recent}</h1><p class="ui-home-sub">${T.recentSub}</p></div></div><div class="ui-home-grid" data-grid="recent-all"></div><p class="ui-note" data-empty="recent-all">${T.noRecent}</p></div>
<div data-page="examples" hidden><div class="ui-home-head"><div><h1 class="ui-home-page-title">${T.examples}</h1><p class="ui-home-sub">${T.examplesNote}</p></div></div><div class="ui-home-grid" data-grid="examples-all"></div><p class="ui-note" data-empty="examples-all">${T.noExamples}</p></div>
</div>`;
  sidePanel(home);
  const launch = q<HTMLInputElement>(home, '[data-a="launch"]');
  launch.checked = stored(AT_LAUNCH) !== '0';
  launch.addEventListener('change', () => store(AT_LAUNCH, launch.checked ? '1' : '0'));
  home.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const v = t.closest<HTMLElement>('[data-v]')?.dataset.v;
    if (v) { view(v); return; }
    if (t.closest('.ui-home-go')) { goOn?.(); return; }
    const a = t.closest<HTMLElement>('[data-a]')?.dataset.a;
    if (a === 'back') { closeHome(); return; }
    if (a === 'new') { closeHome(); void newModel(); return; }
    if (a === 'open') { closeHome(); void openModel(); return; }
    const starter = t.closest<HTMLElement>('[data-starter]')?.dataset.starter;
    const found = STARTERS.find((s) => s.id === starter);
    if (found) { void start(found); return; }
    const tab = t.closest<HTMLElement>('[data-tab]')?.dataset.tab;
    if (tab) { closeHome(); void showTab(tab); return; }
    const card = t.closest<HTMLElement>('.ui-home-card[data-key]')?.dataset.key;
    const c = card ? cards.get(card) : undefined;
    if (c) c.run();
    if (t.closest('[data-cmd]')) closeHome();
  });
  home.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openTabs().length) { e.preventDefault(); e.stopPropagation(); closeHome(); }
  });
  onTabs(paintOpen);
  paintOpen(openTabs());
  docStore.onChange(shoot);
  let first = true;
  docStore.onChange(() => {
    if (!first || !docStore.ready) return;
    first = false;
    if (launch.checked && blankTab()) openHome();
  });
});
