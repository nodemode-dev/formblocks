import { openOutsideAgents } from '../dock-outside';
import { dockView } from '../dock-tour';
import { api, type GridStep, type LibraryPlace, type LibraryPlaceName, type OwnParts, type ShadowStatus } from '../io/api';
import { ask, bridge, mobile, onAndroid } from './android';
import { MB } from './mobile-strings';
import { savePlaceSelect } from './save-ask';
import { library } from '../io/library';
import { GRID_STEPS, settings } from '../io/settings';
import { chordsOf, comboOf, commands, keyLabel, keySpoken, systemKey, type KeyMap, type WindowCommand } from './commands';
import { entryNow, entryStatus, setEntry } from './desktop-entry';
import { lookCorners, lookDensity, lookFont, lookReduced, onLook, setLook, type LookCorners, type LookDensity, type LookFont } from './app-look';
import { Dialog } from './dialogs';
import { displayNow, previewDisplay, setDisplay } from './display';
import type { Display } from './mounts';
import { arrowTurnKeys } from './edit-keys';
import { el, isMac, patchList, q, setAttr, setClass, setHidden, setText, setTitle, store, stored } from './dom';
import { findFormDesign, formDesign, formDesignLine, onFormDesign } from './formdesign-status';
import { FD } from './formdesign-strings';
import { BARS, barHidden, onBars, setBar } from './full-screen';
import { icon } from './icons';
import { workspacePage } from './my-panels/prefs-page';
import { MP } from './my-panels/strings';
import { refreshShapes } from './model-view';
import { newerLibrary } from './library-newer';
import { notice, noticeError } from './notice';
import { keepHolding, setKeepHolding } from './placing';
import { roving, settleRoving } from './roving';
import { providersPage } from './providers-page';
import { realisticRows } from './render-prefs';
import { runCommand } from './run';
import { fadeOn, onFade, setFade } from './step-strip';
import { chosenLanguage, languages, saveLanguage } from './i18n';
import { isLang } from './i18n/langs';
import { S, fill } from './strings';
import { A } from './suite-strings';
import { ACCENTS, accentHex, DEFAULT_ACCENT, DEFAULT_THEME, FAMILY_THEMES, MORE_LOOKS, THEMES } from './theme-list';
import { currentAccent, currentTheme, onTheme, setAccent, setTheme, type Theme } from './themes';
import { liftRow, touchPage } from './touch-prefs';
import { TL } from './tool-strings';
import { TK } from './touch-strings';
import { typingIn } from './typing';
import { readScale, setScale, UI_SCALE_EVENT, UI_SCALE_MAX, UI_SCALE_MIN, UI_SCALE_PRESETS } from './ui-scale';

const T = S.prefs;

export type Page = 'general' | 'building' | 'workspace' | 'space' | 'touch' | 'appearance' | 'keys' | 'library' | 'providers';
const PAGES: Page[] = ['general', 'building', 'workspace', 'space', 'touch', 'appearance', 'keys', 'library', 'providers'];
const pageName = (p: Page): string => (p === 'touch' ? TK.page : p === 'workspace' ? MP.page : T.pages[p] ?? p);
const PAGE_ICONS: Record<Page, string> = { general: 'gear', building: 'brick', workspace: 'columns', space: 'cube', touch: 'touch', appearance: 'palette', keys: 'keyboard', library: 'folder', providers: 'assistant' };
const SPOT_KEY = 'formblocks.dialogSpots';
const ANGLES = ['90', '45', '22.5', '15', '5', '1'] as const;
const WINDOW_KEYS = new Set(['Tab', 'Shift+Tab', 'Mod+J', 'Shift+F10', 'ContextMenu', 'Mod+R', 'Mod+Shift+R', 'F5', 'F12']);

const named = (c: WindowCommand | undefined): string => (c?.title ?? '').replace(/(\.\.\.|…)$/, '');

const keyMapOf = (v: unknown): KeyMap => (v && typeof v === 'object' && !Array.isArray(v) ? v as KeyMap : {});

settings.onChange((s) => commands.setKeys(keyMapOf(s['keys'])));
settings.onNotice((text) => notice(text, 'info'));

export function tellFirstKeys(): void {
  const list = commands.all().map((c) => ({ id: c.id, title: named(c), keys: commands.firstKeys(c.id) }));
  void api.put('/api/settings/window-keys', { commands: list }).catch(() => undefined);
}

commands.onKeys(() => {
  for (const b of Array.from(document.querySelectorAll<HTMLElement>('[data-cmd][title]'))) {
    const c = commands.get(b.dataset.cmd ?? '');
    if (c && (b.title === c.title || b.title.startsWith(`${c.title} · `))) setTitle(b, c.keys ? `${c.title} · ${keyLabel(c.keys)}` : c.title);
  }
});

function row(words: string, label: string, note: string, control: HTMLElement): HTMLElement {
  const r = el(`<div class="ui-pref-row"><div class="ui-pref-text"><div class="ui-pref-label"></div><div class="ui-note ui-pref-note"></div></div><div class="ui-pref-control"></div></div>`);
  r.dataset.words = `${words} ${label} ${note}`.toLowerCase();
  setText(q(r, '.ui-pref-label'), label);
  setText(q(r, '.ui-pref-note'), note);
  setHidden(q(r, '.ui-pref-note'), !note);
  q(r, '.ui-pref-control').append(control);
  return r;
}

function toggle(label: string): HTMLInputElement {
  const box = el<HTMLInputElement>('<input class="ui-pref-switch" type="checkbox" role="switch">');
  box.setAttribute('aria-label', label);
  return box;
}

function slider(label: string, min: number, max: number, step: number, say: string): { box: HTMLElement; input: HTMLInputElement; show(n: number): void } {
  const box = el(`<div class="ui-pref-slider"><input class="ui-pref-range" type="range" min="${min}" max="${max}" step="${step}"><output class="ui-pref-range-value"></output></div>`);
  const input = q<HTMLInputElement>(box, 'input');
  const out = q(box, 'output');
  input.setAttribute('aria-label', label);
  const show = (n: number): void => {
    if (input.value !== String(n) && document.activeElement !== input) input.value = String(n);
    setText(out, fill(say, { n }));
  };
  input.addEventListener('input', () => setText(out, fill(say, { n: Number(input.value) })));
  return { box, input, show };
}

function colourOr(label: string, word: string, options: Array<[string, string]>): { box: HTMLElement; pick: HTMLInputElement; sel: HTMLSelectElement; show(v: string, fallback: string): void } {
  const sel = choice(label, options);
  const pick = el<HTMLInputElement>('<input class="ui-pref-accent" type="color">');
  pick.setAttribute('aria-label', label);
  const box = el('<div class="ui-pref-size-box"></div>');
  box.append(sel, pick);
  const show = (v: string, fallback: string): void => {
    const own = v !== word;
    sel.value = own ? 'custom' : word;
    pick.value = own ? v : fallback;
    setClass(pick, 'is-quiet', !own);
  };
  return { box, pick, sel, show };
}

function choice<V extends string>(label: string, options: Array<[V, string]>): HTMLSelectElement {
  const sel = el<HTMLSelectElement>('<select class="ui-input ui-pref-select"></select>');
  sel.setAttribute('aria-label', label);
  for (const [value, text] of options) {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = text;
    sel.append(o);
  }
  return sel;
}

class Preferences extends Dialog {
  private readonly search = el<HTMLInputElement>(`<input class="ui-input ui-pref-search" type="search" spellcheck="false" autocomplete="off" placeholder="${T.search}" aria-label="${T.search}">`);
  private readonly nav = el('<nav class="ui-pref-nav" role="tablist"></nav>');
  private readonly pages = new Map<Page, HTMLElement>();
  private readonly tabs = new Map<Page, HTMLButtonElement>();
  private page: Page = 'general';
  private readonly onShowPage = new Map<Page, () => void>();

  private readonly rail = el('<div class="ui-pref-rail"></div>');
  private readonly wire = el('<svg class="ui-pref-wire" aria-hidden="true"><path class="ui-pref-wire-shade"></path><path class="ui-pref-wire-line"></path></svg>');
  private readonly port = el('<span class="ui-pref-port" aria-hidden="true"></span>');
  private wireD = '';
  private wireFrame = 0;
  private offset = { x: 0, y: 0 };

  constructor() {
    super(T.title, 'prefs');
    const layout = el('<div class="ui-pref-layout"><div class="ui-pref-pages"></div></div>');
    this.rail.append(this.nav);
    this.frame.append(this.rail, this.wire, this.port);
    const holder = q(layout, '.ui-pref-pages');
    for (const p of PAGES) {
      const tab = el<HTMLButtonElement>(`<button class="ui-pref-tab" type="button" role="tab" id="ui-pref-tab-${p}" aria-controls="ui-pref-page-${p}" title="${pageName(p)}"><span class="ui-pref-tabicon">${icon(PAGE_ICONS[p])}</span><span class="ui-pref-tablabel">${pageName(p)}</span></button>`);
      tab.addEventListener('click', () => this.show(p));
      this.nav.append(tab);
      this.tabs.set(p, tab);
      const page = el(`<section class="ui-pref-page" role="tabpanel" id="ui-pref-page-${p}" aria-labelledby="ui-pref-tab-${p}"><div class="ui-pref-rows"></div><div class="ui-pref-foot"></div></section>`);
      holder.append(page);
      this.pages.set(p, page);
    }
    this.body.append(this.search, layout);
    this.nav.setAttribute('aria-orientation', 'vertical');
    roving(this.nav, () => [...this.tabs.values()], (tab) => tab.click());
    this.search.addEventListener('input', () => this.filter());
    this.general();
    this.building();
    this.space();
    this.reset('touch', touchPage(this.rows('touch'), row, toggle, choice, slider));
    this.appearance();
    this.keys();
    this.library();
    providersPage(this.rows('providers'), row, toggle);
    const own = workspacePage(this.rows('workspace'), row, () => this.close());
    this.reset('workspace', own.reset);
    this.onShowPage.set('workspace', () => requestAnimationFrame(own.paint));
    this.show('general');
    window.addEventListener('resize', () => { if (this.isOpen) this.toSpot(); this.queueWire(); });
    this.nav.addEventListener('scroll', () => this.queueWire(), { passive: true });
    const done = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.done}</button>`);
    done.addEventListener('click', () => this.close());
    this.foot.append(done);
    this.bindMove();
    this.scrim.addEventListener('keydown', (e) => this.keepInside(e));
  }

  private bindMove(): void {
    const head = q(this.frame, '.ui-dialog-head');
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target instanceof Element && e.target.closest('button, input, label'))) return;
      const at = { ...this.offset };
      head.setPointerCapture(e.pointerId);
      const move = (ev: PointerEvent): void => this.moveTo(at.x + ev.clientX - e.clientX, at.y + ev.clientY - e.clientY);
      const up = (): void => {
        head.removeEventListener('pointermove', move);
        head.removeEventListener('pointerup', up);
        head.removeEventListener('pointercancel', up);
        store(SPOT_KEY, JSON.stringify(this.offset));
      };
      head.addEventListener('pointermove', move);
      head.addEventListener('pointerup', up);
      head.addEventListener('pointercancel', up);
    });
  }

  private moveTo(x: number, y: number): void {
    const r = this.frame.getBoundingClientRect();
    if (!r.width) return;
    const left = r.left - this.offset.x;
    const top = r.top - this.offset.y;
    const nx = Math.min(Math.max(x, 48 - r.width - left), window.innerWidth - 48 - left);
    const ny = Math.min(Math.max(y, -top), window.innerHeight - 44 - top);
    this.offset = { x: nx, y: ny };
    this.frame.style.translate = nx || ny ? `${nx}px ${ny}px` : '';
  }

  private toSpot(): void {
    let kept: { x?: unknown; y?: unknown } = {};
    try { kept = JSON.parse(stored(SPOT_KEY) ?? '{}') as typeof kept; } catch { kept = {}; }
    this.offset = { x: 0, y: 0 };
    this.frame.style.translate = '';
    if (typingIn(this.frame)) return;
    if (typeof kept.x === 'number' && typeof kept.y === 'number') this.moveTo(kept.x, kept.y);
  }

  private keepInside(e: KeyboardEvent): void {
    if (e.defaultPrevented) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === ',') { e.preventDefault(); this.close(); return; }
    if (e.key !== 'Tab') return;
    const stops = Array.from(this.frame.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'))
      .filter((n) => n.tabIndex >= 0 && !(n as HTMLButtonElement).disabled && n.offsetParent !== null);
    const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
    if (!edge || (document.activeElement !== edge && document.activeElement !== this.frame)) return;
    e.preventDefault();
    (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
  }

  private queueWire(): void {
    if (!this.wireFrame) this.wireFrame = requestAnimationFrame(() => { this.wireFrame = 0; this.drawWire(); });
  }

  private drawWire(): void {
    if (!this.isOpen) return;
    const F = this.frame.getBoundingClientRect();
    const tab = this.tabs.get(this.page);
    if (!F.width || !tab || tab.hidden) return;
    const T0 = tab.getBoundingClientRect();
    const R = this.rail.getBoundingClientRect();
    const H = q(this.frame, '.ui-dialog-head').getBoundingClientRect();
    const py = Math.round(H.bottom - F.top);
    const sx = Math.round(T0.right - F.left);
    const ty = Math.round(T0.top - F.top + T0.height / 2);
    const trunk = Math.round((R.right - F.left) * 0.45);
    const dy = py - ty;
    const r = 10;
    const dir = dy > 0 ? 1 : -1;
    const d = Math.abs(dy) < 2 * r
      ? `M ${sx} ${ty} H ${trunk} V ${py} H -7`
      : `M ${sx} ${ty} H ${trunk - r} a ${r} ${r} 0 0 ${dir > 0 ? 1 : 0} ${r} ${dir * r} V ${py - dir * r} a ${r} ${r} 0 0 ${dir > 0 ? 0 : 1} ${r} ${dir * r} H -7`;
    if (d !== this.wireD) {
      this.wireD = d;
      for (const p of Array.from(this.wire.querySelectorAll('path'))) p.setAttribute('d', d);
    }
    const shift = `translateY(${py}px)`;
    if (this.port.style.transform !== shift) this.port.style.transform = shift;
  }

  private rows(p: Page): HTMLElement { return q(this.pages.get(p) as HTMLElement, '.ui-pref-rows'); }

  private reset(p: Page, run: () => void): void {
    const b = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.reset}</button>`);
    b.addEventListener('click', run);
    q(this.pages.get(p) as HTMLElement, '.ui-pref-foot').append(b);
  }

  private general(): void {
    const keep = toggle(T.keep.label);
    keep.addEventListener('change', () => setKeepHolding(keep.checked));
    const snap = toggle(T.snap.label);
    snap.addEventListener('change', () => { void runCommand('snap.set', { on: snap.checked }).then(() => settings.refresh()); });
    const grid = choice<GridStep>(T.grid.label, GRID_STEPS.map((g) => [g, S.status.gridSteps[g] ?? g]));
    grid.addEventListener('change', () => { void runCommand('grid.step', { step: grid.value }).then(() => settings.refresh()); });
    const overlap = toggle(T.overlap.label);
    overlap.addEventListener('change', () => { void runCommand('overlap.set', { on: overlap.checked }).then(() => settings.refresh()); });
    const nested = toggle(T.nested.label);
    nested.addEventListener('change', () => { void runCommand('overlap.nested', { on: nested.checked }).then(() => settings.refresh()); });
    const lang = choice(T.language.label, languages().map(([code, name]) => [code, name]));
    lang.dataset.noI18n = '';
    lang.value = chosenLanguage();
    lang.addEventListener('change', () => { if (isLang(lang.value)) { saveLanguage(lang.value); notice(T.language.saved, 'ok'); } });
    this.rows('general').append(
      row('language translation chinese interface locale', T.language.label, T.language.note, lang),
      row('drop', T.keep.label, T.keep.note, keep),
      row('snap', T.snap.label, T.snap.note, snap),
      row('grid', T.grid.label, T.grid.note, grid),
      liftRow(row, choice),
      row('overlap', T.overlap.label, T.overlap.note, overlap),
      row('overlap nested hollow', T.nested.label, T.nested.note, nested),
    );
    if (mobile()) this.rows('general').append(row('save export picture video manual documents folder place', MB.prefLabel, MB.prefNote, savePlaceSelect()));
    if (!mobile()) {
      const again = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.dockTour.again}</button>`);
      const tour = row('agent dock tour guide help', T.dockTour.label, T.dockTour.later, again);
      const note = q(tour, '.ui-pref-note');
      note.style.visibility = 'hidden';
      note.setAttribute('role', 'status');
      again.addEventListener('click', () => {
        const open = dockView.open();
        note.style.visibility = open ? 'hidden' : 'visible';
        if (open) this.close();
        commands.run('dock.tour');
      });
      this.rows('general').append(tour);
    }
    const menuEntry = toggle(T.menuEntry.label);
    const menuRow = row('applications menu desktop entry appimage launcher', T.menuEntry.label, T.menuEntry.note, menuEntry);
    this.rows('general').append(menuRow);
    const paintEntry = (): void => {
      const s = entryNow();
      menuRow.dataset.off = String(!s?.appimage);
      setHidden(menuRow, !s?.appimage);
      menuEntry.checked = !!s?.enabled;
    };
    menuEntry.addEventListener('change', () => { void setEntry(menuEntry.checked).then((ok) => { if (!ok) notice(S.desktopEntry.failed, 'error'); paintEntry(); }); });
    paintEntry();
    void entryStatus().then(paintEntry);
    const paint = (): void => {
      keep.checked = keepHolding();
      snap.checked = settings.value.snap;
      grid.value = settings.value.grid_step;
      overlap.checked = settings.value.overlap;
      nested.checked = settings.value.overlap_nested === true;
    };
    settings.onChange(paint);
    paint();
    this.reset('general', () => {
      setKeepHolding(true);
      void Promise.all([runCommand('snap.set', { on: true }), runCommand('grid.step', { step: 'stud' }), runCommand('overlap.set', { on: false }), runCommand('overlap.nested', { on: false }), settings.set({ lift_step: 'grid' })]).then(() => settings.refresh());
      paint();
    });
  }

  private building(): void {
    const angle = choice<string>(T.angle.label, ANGLES.map((a) => [a, fill(T.angle.value, { n: a })]));
    angle.addEventListener('change', () => { void runCommand('angle.step', { step: Number(angle.value) }).then(() => settings.refresh()); });
    const fade = toggle(T.fade.label);
    fade.addEventListener('change', () => setFade(fade.checked));
    const rings = toggle(T.rings.label);
    rings.addEventListener('change', () => { void runCommand('view.connectors', { on: rings.checked }).then(() => settings.refresh()); });
    const limits = toggle(T.limits.label);
    limits.addEventListener('change', () => { void runCommand('joint.ball_limits', { on: limits.checked }).then(() => settings.refresh()); });
    const fdPath = el<HTMLInputElement>(`<input class="ui-input ui-pref-path" type="text" spellcheck="false" autocomplete="off" placeholder="${FD.placeholder}" aria-label="${FD.placeholder}">`);
    const fdFind = el<HTMLButtonElement>(`<button class="ui-btn" type="button" title="${FD.findHint}">${FD.find}</button>`);
    const fdLine = el('<div class="ui-note ui-pref-fd" role="status"></div>');
    const fdRow = el('<div class="ui-card-row"></div>');
    const fdBox = el('<div></div>');
    fdRow.append(fdPath, fdFind);
    fdBox.append(fdRow, fdLine);
    const fdSay = (): void => { setText(fdLine, formDesignLine()); setClass(fdLine, 'is-bad', Boolean(formDesign()?.reason)); };
    const fdSave = async (): Promise<void> => {
      const chosen = fdPath.value.trim() || null;
      if (chosen === (settings.value['formdesign_path'] ?? null) || await settings.set({ formdesign_path: chosen })) await findFormDesign();
    };
    onFormDesign(fdSay);
    fdSay();
    void findFormDesign();
    fdFind.addEventListener('click', () => { void fdSave(); });
    fdPath.addEventListener('keydown', (e) => { if (e.key === 'Enter') void fdSave(); });
    this.rows('building').append(
      row('angle step turn rotate degrees', T.angle.label, T.angle.note, angle),
      row('fade dim earlier steps walk', T.fade.label, T.fade.note, fade),
      row('connection points connectors rings hover join snap', T.rings.label, T.rings.note, rings),
      row('ball socket joint limit swing slot turn', T.limits.label, T.limits.note, limits),
      row('formdesign building manual instructions pdf layout', FD.label, FD.note, fdBox),
    );
    const paint = (): void => {
      const v = String(settings.value['angle_step'] ?? 90);
      angle.value = ANGLES.find((a) => Number(a) === Number(v)) ?? '90';
      fade.checked = fadeOn();
      rings.checked = settings.value['show_connectors'] === true;
      limits.checked = settings.value['ball_limits'] !== false;
      if (document.activeElement !== fdPath) fdPath.value = String(settings.value['formdesign_path'] ?? '');
    };
    settings.onChange(paint);
    onFade(paint);
    paint();
    this.reset('building', () => {
      setFade(true);
      void Promise.all([runCommand('angle.step', { step: 90 }), runCommand('view.connectors', { on: false }), runCommand('joint.ball_limits', { on: true })]).then(() => settings.refresh());
      paint();
    });
  }

  private space(): void {
    const P = T.space;
    const V = S.display.values;
    const opts = (list: string[], words: Record<string, string> = V): Array<[string, string]> => list.map((v): [string, string] => [v, words[v] ?? v]);
    const rows = this.rows('space');
    const background = choice(P.background.label, opts(['theme', 'white', 'solid', 'gradient']));
    const top = el<HTMLInputElement>('<input class="ui-pref-accent" type="color">');
    top.setAttribute('aria-label', P.top.label);
    const bottom = colourOr(P.bottom.label, 'auto', [['auto', P.bottom.auto], ['custom', P.bottom.custom]]);
    const style = choice(P.style.label, opts(['edges', 'shaded', 'flat', 'wireframe', 'xray']));
    const edges = choice(P.edges.label, opts(['part', 'black', 'grey', 'white'], P.values));
    const edgeWidth = slider(P.edgeWidth.label, 100, 800, 25, P.edgeWidth.value);
    const highlight = choice(P.highlight.label, opts(['tint', 'outline', 'off']));
    const lighting = choice(P.lighting.label, opts(['studio', 'bright', 'dramatic']));
    const bright = slider(P.brightness.label, 50, 200, 10, P.brightness.value);
    const smooth = toggle(P.smooth.label);
    const grid = toggle(P.grid.label);
    const axes = toggle(P.axes.label);
    const gridColour = colourOr(P.gridColour.label, 'theme', [['theme', P.gridColour.theme], ['custom', P.gridColour.custom]]);
    const strength = slider(P.strength.label, 10, 100, 5, P.strength.value);
    const major = choice(P.major.label, ['4', '8', '10', '16', '32', '48'].map((n): [string, string] => [n, fill(P.major.value, { n })]));
    const ground = toggle(P.ground.label);
    const groundColour = el<HTMLInputElement>('<input class="ui-pref-accent" type="color">');
    groundColour.setAttribute('aria-label', P.groundColour);
    const groundBox = el('<div class="ui-pref-size-box"></div>');
    groundBox.append(ground, groundColour);
    const cube = toggle(P.cube.label);
    const projection = choice(P.projection.label, [['perspective', P.projection.perspective], ['orthographic', P.projection.orthographic]]);
    const fov = slider(P.fov.label, 10, 100, 1, P.fov.value);
    const fovRow = row('camera field of view fov angle wide lens', P.fov.label, P.fov.note, fov.box);
    rows.append(
      el(`<p class="ui-note ui-pref-lead">${P.lead}</p>`),
      row('background backdrop sky colour', P.background.label, P.background.note, background),
      row('background colour solid gradient top', P.top.label, P.top.note, top),
      row('gradient bottom colour', P.bottom.label, P.bottom.note, bottom.box),
      row('style render shaded flat wireframe xray see-through', P.style.label, P.style.note, style),
      row('edge lines outline colour black white', P.edges.label, P.edges.note, edges),
      row('edge line thickness width bold thick thin transparent', P.edgeWidth.label, P.edgeWidth.note, edgeWidth.box),
      row('selection highlight tint outline', P.highlight.label, P.highlight.note, highlight),
      row('lighting light studio bright dramatic', P.lighting.label, P.lighting.note, lighting),
      row('light strength brightness exposure', P.brightness.label, P.brightness.note, bright.box),
      row('smooth shading curved facets', P.smooth.label, P.smooth.note, smooth),
      row('ground grid lines studs', P.grid.label, P.grid.note, grid),
      row('axis axes lines origin red blue', P.axes.label, P.axes.note, axes),
      row('grid colour', P.gridColour.label, P.gridColour.note, gridColour.box),
      row('grid strength opacity faint', P.strength.label, P.strength.note, strength.box),
      row('grid major lines spacing baseplate', P.major.label, P.major.note, major),
      row('solid ground floor plane colour', P.ground.label, P.ground.note, groundBox),
      row('view cube navigation', P.cube.label, P.cube.note, cube),
      row('camera projection perspective orthographic', P.projection.label, P.projection.note, projection),
      fovRow,
      ...realisticRows(row, toggle, choice),
    );
    const cam = { projection: 'perspective', fov: 35 };
    const paintCamera = (): void => {
      projection.value = cam.projection;
      fov.show(Math.round(cam.fov));
      fov.input.disabled = cam.projection !== 'perspective';
      setClass(fovRow, 'is-off', cam.projection !== 'perspective');
    };
    const readCamera = (): void => {
      void api.run('camera.get', {}).then((a) => {
        const r = (a.result ?? {}) as { projection?: string; fov?: number };
        if (r.projection) cam.projection = r.projection;
        if (typeof r.fov === 'number') cam.fov = r.fov;
        paintCamera();
      }, () => undefined);
    };
    this.onShowPage.set('space', readCamera);
    const paint = (): void => {
      const d = displayNow();
      background.value = d.background;
      if (top.value !== d.colour) top.value = d.colour;
      setClass(top, 'is-quiet', d.background !== 'solid' && d.background !== 'gradient');
      bottom.show(d.colour2, '#0e0f11');
      bottom.sel.disabled = d.background !== 'gradient';
      style.value = d.style;
      edges.value = d.edges;
      edges.disabled = d.style === 'shaded';
      edgeWidth.show(d.edge_width);
      edgeWidth.input.disabled = d.style === 'shaded';
      highlight.value = d.highlight;
      lighting.value = d.lighting;
      lighting.disabled = d.style === 'flat';
      bright.show(d.brightness);
      smooth.checked = d.smooth;
      grid.checked = d.grid;
      axes.checked = d.axes;
      gridColour.show(d.grid_colour, '#5a606a');
      strength.show(d.grid_strength);
      major.value = String(d.grid_major);
      ground.checked = d.ground;
      if (groundColour.value !== d.ground_colour) groundColour.value = d.ground_colour;
      setClass(groundColour, 'is-quiet', !d.ground);
      cube.checked = d.cube;
    };
    background.addEventListener('change', () => setDisplay({ background: background.value as Display['background'] }));
    top.addEventListener('input', () => previewDisplay({ colour: top.value, background: displayNow().background === 'gradient' ? 'gradient' : 'solid' }));
    top.addEventListener('change', () => setDisplay({ colour: top.value.toLowerCase(), background: displayNow().background === 'gradient' ? 'gradient' : 'solid' }));
    bottom.sel.addEventListener('change', () => { if (bottom.sel.value === 'auto') setDisplay({ colour2: 'auto' }); else bottom.pick.click(); });
    bottom.pick.addEventListener('input', () => previewDisplay({ colour2: bottom.pick.value, background: 'gradient' }));
    bottom.pick.addEventListener('change', () => setDisplay({ colour2: bottom.pick.value.toLowerCase(), background: 'gradient' }));
    style.addEventListener('change', () => setDisplay({ style: style.value as Display['style'] }));
    edges.addEventListener('change', () => setDisplay({ edges: edges.value as Display['edges'] }));
    edgeWidth.input.addEventListener('input', () => previewDisplay({ edge_width: Number(edgeWidth.input.value) }));
    edgeWidth.input.addEventListener('change', () => setDisplay({ edge_width: Number(edgeWidth.input.value) }));
    highlight.addEventListener('change', () => setDisplay({ highlight: highlight.value as Display['highlight'] }));
    lighting.addEventListener('change', () => setDisplay({ lighting: lighting.value as Display['lighting'] }));
    bright.input.addEventListener('input', () => previewDisplay({ brightness: Number(bright.input.value) }));
    bright.input.addEventListener('change', () => setDisplay({ brightness: Number(bright.input.value) }));
    smooth.addEventListener('change', () => setDisplay({ smooth: smooth.checked }));
    grid.addEventListener('change', () => setDisplay({ grid: grid.checked }));
    axes.addEventListener('change', () => setDisplay({ axes: axes.checked }));
    gridColour.sel.addEventListener('change', () => { if (gridColour.sel.value === 'theme') setDisplay({ grid_colour: 'theme' }); else gridColour.pick.click(); });
    gridColour.pick.addEventListener('input', () => previewDisplay({ grid_colour: gridColour.pick.value }));
    gridColour.pick.addEventListener('change', () => setDisplay({ grid_colour: gridColour.pick.value.toLowerCase() }));
    strength.input.addEventListener('input', () => previewDisplay({ grid_strength: Number(strength.input.value) }));
    strength.input.addEventListener('change', () => setDisplay({ grid_strength: Number(strength.input.value) }));
    major.addEventListener('change', () => setDisplay({ grid_major: Number(major.value) }));
    ground.addEventListener('change', () => setDisplay({ ground: ground.checked }));
    groundColour.addEventListener('input', () => previewDisplay({ ground_colour: groundColour.value, ground: true }));
    groundColour.addEventListener('change', () => setDisplay({ ground_colour: groundColour.value.toLowerCase(), ground: true }));
    cube.addEventListener('change', () => setDisplay({ cube: cube.checked }));
    projection.addEventListener('change', () => { cam.projection = projection.value; paintCamera(); void runCommand('camera.projection', { projection: projection.value }); });
    fov.input.addEventListener('change', () => { cam.fov = Number(fov.input.value); paintCamera(); void runCommand('camera.set', { fov: cam.fov }); });
    settings.onChange(paint);
    paint();
    paintCamera();
    this.reset('space', () => { void runCommand('view.display_reset').then(() => settings.refresh()); });
  }

  private bars(): void {
    const made = BARS.map((bar) => {
      const words = TL.full[bar];
      const box = toggle(words.label);
      box.addEventListener('change', () => setBar(bar, box.checked));
      this.rows('appearance').append(row(`full screen system bars android ${bar} hide fullscreen immersive`, words.label, words.note, box));
      return [bar, box] as const;
    });
    const paint = (): void => { for (const [bar, box] of made) box.checked = barHidden(bar); };
    onBars(paint);
    paint();
  }

  private appearance(): void {
    const theme = choice<Theme>(T.theme.label, FAMILY_THEMES.map((t): [string, string] => [t.id, t.label]));
    const more = document.createElement('optgroup');
    more.label = T.theme.more;
    more.append(...MORE_LOOKS.map((t) => new Option(t.label, t.id)));
    theme.append(more);
    theme.addEventListener('change', () => setTheme(theme.value));
    this.rows('appearance').append(row(`theme colours dark light amoled ${THEMES.map((t) => t.label).join(' ')}`, T.theme.label, T.theme.note, theme));
    const accent = choice<string>(T.accent.label, [...ACCENTS, ['custom', T.accent.custom]]);
    const accentPick = el<HTMLInputElement>('<input class="ui-pref-accent" type="color">');
    accentPick.setAttribute('aria-label', T.accent.customLabel);
    const accentBox = el('<div class="ui-pref-size-box"></div>');
    accentBox.append(accent, accentPick);
    this.rows('appearance').append(row('accent colour color highlight orange', T.accent.label, T.accent.note, accentBox));
    const paintAccent = (): void => {
      const now = currentAccent();
      accent.value = ACCENTS.some(([v]) => v === now) ? now : 'custom';
      accentPick.value = accentHex(now, currentTheme());
    };
    accent.addEventListener('change', () => { if (accent.value !== 'custom') setAccent(accent.value); else accentPick.click(); });
    accentPick.addEventListener('input', () => setAccent(accentPick.value.toLowerCase()));
    onTheme(paintAccent);
    paintAccent();
    const presets = UI_SCALE_PRESETS.map((p) => String(Math.round(p * 100)));
    const size = choice<string>(T.size.label, [...presets.map((p): [string, string] => [p, fill(T.size.value, { n: p })]), ['custom', T.size.custom]]);
    const custom = el<HTMLInputElement>(`<input class="ui-input ui-pref-size" type="number" min="${UI_SCALE_MIN * 100}" max="${UI_SCALE_MAX * 100}" step="5" inputmode="numeric">`);
    custom.setAttribute('aria-label', T.size.customLabel);
    const sizeBox = el('<div class="ui-pref-size-box"></div>');
    sizeBox.append(size, custom);
    this.rows('appearance').append(row('interface size scale zoom larger smaller percent', T.size.label, T.size.note, sizeBox));
    const paintSize = (): void => {
      const n = String(Math.round(readScale() * 100));
      size.value = presets.includes(n) ? n : 'custom';
      if (document.activeElement !== custom) custom.value = n;
    };
    size.addEventListener('change', () => { if (size.value !== 'custom') void setScale(Number(size.value) / 100).then(paintSize); else custom.focus(); });
    custom.addEventListener('change', () => { const n = Number(custom.value); if (Number.isFinite(n) && custom.value !== '') void setScale(n / 100).then(() => { custom.value = String(Math.round(readScale() * 100)); paintSize(); }); });
    document.addEventListener(UI_SCALE_EVENT, paintSize);
    paintSize();
    if (onAndroid()) this.bars();
    const font = choice<LookFont>(T.font.label, [['inter', T.font.inter], ['system', T.font.system], ['rounded', T.font.rounded]]);
    const corners = choice<LookCorners>(T.corners.label, [['square', T.corners.square], ['soft', T.corners.soft], ['round', T.corners.round]]);
    const motion = toggle(T.motion.label);
    const density = choice<LookDensity>(T.density.label, [['compact', T.density.compact], ['regular', T.density.regular], ['roomy', T.density.roomy]]);
    this.rows('appearance').append(
      row('density compact roomy spacing rows smaller larger', T.density.label, T.density.note, density),
      row('font type typeface text system rounded inter', T.font.label, T.font.note, font),
      row('corners radius round square rounded', T.corners.label, T.corners.note, corners),
      row('motion animation reduce fades slides', T.motion.label, T.motion.note, motion),
    );
    const paintLook = (): void => { font.value = lookFont(); corners.value = lookCorners(); density.value = lookDensity(); motion.checked = lookReduced(); };
    density.addEventListener('change', () => setLook({ density: density.value as LookDensity }));
    font.addEventListener('change', () => setLook({ font: font.value as LookFont }));
    corners.addEventListener('change', () => setLook({ corners: corners.value as LookCorners }));
    motion.addEventListener('change', () => setLook({ reduced: motion.checked }));
    onLook(paintLook);
    paintLook();
    const paint = (t: Theme): void => { theme.value = t; };
    onTheme(paint);
    paint(currentTheme());
    this.reset('appearance', () => { setTheme(DEFAULT_THEME); setAccent(DEFAULT_ACCENT); setLook({ font: 'inter', corners: 'soft', density: 'regular', reduced: false }); void setScale(1).then(paintSize); });
  }

  private keys(): void {
    const K = T.keyEdit;
    const list = el('<div class="ui-pref-keys"></div>');
    const keyRow = (): HTMLElement => el(`<div class="ui-pref-key"><span class="ui-pref-key-name"></span><button class="ui-pref-key-combo" type="button" data-act="change"></button><button class="ui-icon-btn ui-pref-key-reset" type="button" data-act="reset">${icon('undo')}</button></div>`);
    const dock = keyRow();
    dock.dataset.words = `${T.dockKey} ${keyLabel('Mod+J')}`.toLowerCase();
    setText(q(dock, '.ui-pref-key-name'), T.dockKey);
    setText(q(dock, '.ui-pref-key-combo'), keyLabel('Mod+J'));
    setAttr(q(dock, '.ui-pref-key-combo'), 'aria-label', `${keySpoken('Mod+J')}, ${K.dock}`);
    setTitle(q(dock, '.ui-pref-key-combo'), K.dock);
    q<HTMLButtonElement>(dock, '.ui-pref-key-combo').disabled = true;
    q<HTMLButtonElement>(dock, '.ui-pref-key-reset').disabled = true;
    const say = el(`<div class="ui-pref-key-say" aria-live="polite"><span class="ui-note ui-pref-key-say-text"></span><span class="ui-pref-key-say-acts" hidden><button class="ui-btn ui-btn-primary" type="button" data-act="swap">${K.swap}</button><button class="ui-btn" type="button" data-act="cancel">${K.cancel}</button></span></div>`);
    const sayText = q(say, '.ui-pref-key-say-text');
    const sayActs = q(say, '.ui-pref-key-say-acts');
    const mod = keyLabel('Mod');
    const arrows = toggle(T.arrows.label);
    const arrowsOn = (): boolean => {
      const now = commands.changedKeys();
      return Object.entries(arrowTurnKeys()).every(([id, chords]) => JSON.stringify(now[id]) === JSON.stringify(chords));
    };
    arrows.addEventListener('change', () => {
      const preset = arrowTurnKeys();
      const next = { ...commands.changedKeys() };
      for (const id of Object.keys(preset)) {
        if (arrows.checked) next[id] = preset[id] as string[];
        else delete next[id];
      }
      offer = null;
      waiting = null;
      save(next, fill(arrows.checked ? T.arrows.on : T.arrows.off, { mod }));
    });
    commands.onKeys(() => { arrows.checked = arrowsOn(); });
    arrows.checked = arrowsOn();
    this.rows('keys').append(el(`<p class="ui-note ui-pref-lead">${isMac ? `${T.keysLead} ${T.keysMac}` : T.keysLead}</p>`), row('arrow keys turn rotate nudge', T.arrows.label, fill(T.arrows.note, { mod }), arrows), say, dock, list);
    let waiting: WindowCommand | null = null;
    let offer: { c: WindowCommand; combo: string; other: WindowCommand } | null = null;
    const tell = (text: string, ask = false): void => {
      setText(sayText, text);
      setHidden(sayActs, !ask);
    };
    const words = (c: WindowCommand): string => chordsOf(c).map(keyLabel).join(' · ') || K.none;
    const save = (map: KeyMap, done: string): void => {
      void settings.set({ keys: map }).then((ok) => { if (ok) tell(done); });
    };
    const keep = (map: KeyMap, id: string, chords: string[]): KeyMap => {
      const next = { ...map };
      if (JSON.stringify(chords) === JSON.stringify(commands.firstKeys(id))) delete next[id];
      else next[id] = chords;
      return next;
    };
    const focusRow = (c: WindowCommand): void => q<HTMLButtonElement>(list, `[data-key="${CSS.escape(c.id)}"] [data-act="change"]`).focus();
    const stopWaiting = (): void => {
      if (!waiting) return;
      const was = waiting;
      waiting = null;
      paint();
      focusRow(was);
    };
    const give = (c: WindowCommand, combo: string): void => {
      save(keep(commands.changedKeys(), c.id, [combo]), fill(K.set, { name: named(c), key: keyLabel(combo) }));
    };
    const swap = (): void => {
      if (!offer) return;
      const { c, combo, other } = offer;
      offer = null;
      focusRow(c);
      const old = c.keys;
      const theirs = chordsOf(other).flatMap((k) => (k === combo ? (old ? [old] : []) : [k]));
      save(keep(keep(commands.changedKeys(), other.id, theirs), c.id, [combo]), fill(K.swapped, { name: named(c), key: keyLabel(combo), other: named(other), old: old ? keyLabel(old) : K.none }));
    };
    q(say, '[data-act="swap"]').addEventListener('click', swap);
    q(say, '[data-act="cancel"]').addEventListener('click', () => { if (offer) focusRow(offer.c); offer = null; tell(K.cancelled); });
    const resetOne = (c: WindowCommand): void => {
      const taken = commands.firstKeys(c.id).map((k) => [k, commands.holder(k)] as const).find(([, h]) => h && h.id !== c.id);
      if (taken) { tell(fill(K.resetTaken, { key: keyLabel(taken[0]), name: named(c), other: named(taken[1]) })); return; }
      const next = { ...commands.changedKeys() };
      delete next[c.id];
      focusRow(c);
      save(next, fill(K.resetDone, { name: named(c), key: commands.firstKeys(c.id).map(keyLabel).join(' · ') || K.none }));
    };
    const press = (e: KeyboardEvent): void => {
      if (!waiting || e.isComposing || ['Shift', 'Control', 'Alt', 'Meta', 'OS', 'AltGraph', 'CapsLock'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      const c = waiting;
      const combo = comboOf(e);
      if (combo === 'Escape') { tell(K.stopped); stopWaiting(); return; }
      if (combo.startsWith('Other+')) { tell(fill(K.other, { mod: isMac ? K.control : K.superKey, main: keyLabel('Mod'), alt: keyLabel('Alt') })); return; }
      if (systemKey(combo)) { tell(fill(K.system, { key: keyLabel(combo) })); return; }
      const other = commands.holder(combo);
      if (WINDOW_KEYS.has(combo) && other?.id !== c.id) { tell(fill(K.window, { key: keyLabel(combo) })); return; }
      stopWaiting();
      if (other?.id === c.id) { tell(fill(K.same, { name: named(c), key: keyLabel(combo) })); return; }
      if (other) {
        offer = { c, combo, other };
        tell(fill(c.keys ? K.clash : K.clashNone, { key: keyLabel(combo), other: named(other), old: c.keys ? keyLabel(c.keys) : '' }), true);
        q<HTMLButtonElement>(say, '[data-act="swap"]').focus();
        return;
      }
      give(c, combo);
    };
    this.frame.addEventListener('keydown', press, true);
    list.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-act]') : null;
      const c = commands.get(b?.closest<HTMLElement>('.ui-pref-key')?.dataset.key ?? '');
      if (!b || !c) return;
      offer = null;
      if (b.dataset.act === 'reset') { resetOne(c); return; }
      waiting = c;
      paint();
      tell(fill(K.press, { name: named(c) }));
    });
    const paint = (): void => {
      patchList(list, commands.all(), {
        key: (c) => c.id,
        create: keyRow,
        update: (node, c) => {
          const now = waiting?.id === c.id;
          const own = c.id in commands.changedKeys();
          node.dataset.words = `${c.title} ${c.group} ${words(c)}`.toLowerCase();
          setText(q(node, '.ui-pref-key-name'), c.title);
          setText(q(node, '.ui-pref-key-combo'), now ? K.waiting : words(c));
          setAttr(q(node, '.ui-pref-key-combo'), 'aria-label', fill(K.changeFor, { name: c.title, key: now ? K.waiting : chordsOf(c).map(keySpoken).join(', ') || K.none }));
          setTitle(q(node, '.ui-pref-key-combo'), K.change);
          setClass(node, 'is-waiting', now);
          setClass(node, 'is-changed', own);
          setClass(node, 'is-none', !chordsOf(c).length);
          setAttr(q(node, '.ui-pref-key-reset'), 'aria-label', fill(K.resetFor, { name: c.title }));
          setTitle(q(node, '.ui-pref-key-reset'), K.reset);
          q<HTMLButtonElement>(node, '.ui-pref-key-reset').disabled = !own;
        },
      });
    };
    commands.onKeys(() => { if (this.isOpen) { paint(); this.filter(); } });
    this.reset('keys', () => {
      const taken = Object.keys(commands.changedKeys()).length;
      offer = null;
      waiting = null;
      if (!taken) { tell(K.allFirst); paint(); return; }
      save({}, K.allReset);
    });
    this.paintKeys = () => { waiting = null; offer = null; tell(''); paint(); };
  }

  private paintKeys: () => void = () => undefined;

  private library(): void {
    const where = el('<div class="ui-pref-value"></div>');
    const attribution = el<HTMLParagraphElement>('<p class="ui-note ui-about-attribution"></p>');
    const folder = el<HTMLInputElement>(`<input class="ui-input ui-pref-path" type="text" spellcheck="false" autocomplete="off" placeholder="${S.library.findPlaceholder}" aria-label="${T.folder.label}">`);
    const use = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.library.use}</button>`);
    const check = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.check.button}</button>`);
    const agents = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.agents.button}</button>`);
    agents.addEventListener('click', () => { this.close(); openOutsideAgents(); });
    const useBox = el('<div class="ui-card-row"></div>');
    useBox.append(folder, use);
    use.addEventListener('click', () => {
      const path = folder.value.trim();
      if (!path) { folder.focus(); return; }
      void api.libraryUse(path).then(() => { notice(S.library.found, 'ok'); void library.refresh(); }, noticeError);
    });
    folder.addEventListener('keydown', (e) => { if (e.key === 'Enter') use.click(); });
    const newer = newerLibrary();
    const checkBox = el('<div class="ui-pref-value"></div>');
    checkBox.append(check, newer.node);
    check.addEventListener('click', () => {
      check.disabled = true;
      void api.libraryCheck()
        .then((a) => {
          const source = (a as { in_use?: { source: string } }).in_use?.source ?? '';
          newer.offer(a.available && source !== 'setting' && source !== 'environment');
          notice(fill(a.available ? T.check.newer : T.check.same, { reason: a.reason }), 'ok');
        }, noticeError)
        .finally(() => { check.disabled = false; });
    });
    this.rows('library').append(
      row('library folder update', T.inUse.label, '', where),
      row('attribution licence authors', T.attribution, '', attribution),
      row('library folder another', T.folder.label, T.folder.note, useBox),
      row('update check network', T.check.label, T.check.note, checkBox),
      row('agents outside ask allowed blocked', T.agents.label, T.agents.note, agents),
    );
    const paint = (): void => {
      const s = library.status;
      setText(where, s?.found ? fill(T.inUse.value, { update: s.update, folder: s.folder ?? '' }) : S.about.noLibrary);
      setText(attribution, s?.card.attribution ?? '');
    };
    library.onChange(paint);
    paint();
    this.own();
    this.shadow();
    this.place();
  }

  /** Android only: the library, own parts and shadow library kept in Documents/FormBlocks, with All files access. */
  private place(): void {
    if (!onAndroid()) return;
    const P = T.place;
    const sw = toggle(P.label);
    const where = el('<div class="ui-pref-value"></div>');
    const box = el('<div class="ui-card-row"></div>');
    box.append(sw, where);
    this.rows('library').append(row('library documents folder file manager all files access android move', P.label, P.note, box));
    let timer = 0;
    let asking = false;
    const paint = (s: LibraryPlace): void => {
      const j = s.job;
      const on = s.chosen === 'documents';
      if (!asking && sw.checked !== on) sw.checked = on;
      sw.disabled = asking || !s.available || j.running;
      const movedNow = j.outcome === 'done' && j.to === s.chosen;
      let text = on ? fill(P.inDocuments, { folder: s.folder }) : fill(P.inApp, { folder: s.folder });
      if (j.running) text = fill(P.copying, { done: String(j.done), total: String(j.total) });
      else if (j.outcome === 'failed') text = fill(P.failed, { why: j.error });
      else if (s.chosen !== s.in_use && on) text = movedNow ? fill(P.next, { folder: s.documents }) : P.lost;
      else if (s.chosen !== s.in_use) text = fill(P.back, { folder: s.documents });
      if (!j.running && j.skipped > 0) text = `${text} ${fill(P.skipped, { n: String(j.skipped) })} ${P.kept}`;
      setText(where, text);
      window.clearTimeout(timer);
      if (j.running) timer = window.setTimeout(refresh, 1000);
    };
    const refresh = (): void => { void api.libraryPlace().then(paint, () => undefined); };
    const access = (want: LibraryPlaceName): Promise<boolean> => {
      const b = bridge();
      if (!b) return Promise.resolve(false);
      return ask((t) => b.filesAccess(t), 20000).then((has) => {
        if (has === 'yes' || want !== 'documents') return has === 'yes';
        return ask((t) => b.filesAllow(t)).then((now) => now === 'yes');
      });
    };
    sw.addEventListener('change', () => {
      const want: LibraryPlaceName = sw.checked ? 'documents' : 'app';
      asking = true;
      sw.disabled = true;
      void access(want)
        .then((has) => {
          if (want === 'documents' && !has) { notice(P.noAccess, 'info'); return; }
          return api.libraryPlaceSet(want, has).then(paint);
        })
        .catch(noticeError)
        .finally(() => { asking = false; refresh(); });
    });
    refresh();
  }

  /** Parts of the person's own, picked as files (the system's picker on Android), copied beside the library. */
  private own(): void {
    const O = T.own;
    const state = el('<div class="ui-pref-value"></div>');
    const pick = el<HTMLInputElement>('<input type="file" multiple accept=".dat,.ldr,.zip" hidden>');
    const add = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${O.add}</button>`);
    const remove = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${O.remove}</button>`);
    const addBox = el('<div class="ui-card-row"></div>');
    addBox.append(add, pick);
    this.rows('library').append(
      row('own parts custom nanoblock unofficial add import android', O.label, O.note, addBox),
      row('own parts remove custom', O.removeLabel, O.removeNote, remove),
    );
    const paint = (s: OwnParts): void => {
      const any = s.parts + s.subparts + s.primitives > 0;
      setText(state, any ? fill(O.count, { parts: String(s.parts), subparts: String(s.subparts), primitives: String(s.primitives), folder: s.folder }) : O.none);
      remove.disabled = !any;
    };
    addBox.append(state);
    add.addEventListener('click', () => pick.click());
    pick.addEventListener('change', () => {
      const files = Array.from(pick.files ?? []);
      pick.value = '';
      if (!files.length) return;
      add.disabled = true;
      let added = 0;
      void files.reduce<Promise<void>>((chain, f) => chain.then(() => api.ownAdd(f.name, f).then((s) => { added += s.added; paint(s); })), Promise.resolve())
        .then(() => { notice(fill(O.added, { n: String(added) }), 'ok'); refreshShapes(); void library.refresh(); }, noticeError)
        .finally(() => { add.disabled = false; });
    });
    remove.addEventListener('click', () => { void api.ownRemove().then((s) => { paint(s); notice(O.removed, 'ok'); refreshShapes(); void library.refresh(); }, noticeError); });
    void api.ownParts().then(paint, () => undefined);
  }

  private shadow(): void {
    const W = T.shadow;
    const state = el('<div class="ui-pref-value"></div>');
    const caution = el<HTMLParagraphElement>('<p class="ui-note ui-pref-caution"></p>');
    const shadowFolder = el<HTMLInputElement>(`<input class="ui-input ui-pref-path" type="text" spellcheck="false" autocomplete="off" aria-label="${W.folderLabel}">`);
    const shadowUse = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.library.use}</button>`);
    const fetchBtn = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${W.fetch}</button>`);
    const remove = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${W.remove}</button>`);
    const useBox = el('<div class="ui-card-row"></div>');
    useBox.append(shadowFolder, shadowUse);
    const zipPick = el<HTMLInputElement>('<input type="file" accept=".zip" hidden>');
    const zipBtn = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${W.zip}</button>`);
    const zipBox = el('<div class="ui-card-row"></div>');
    zipBox.append(zipBtn, zipPick);
    const what = row('shadow library optional connections third party', W.label, '', state);
    const fetchRow = row('shadow library fetch download consent', W.fetchLabel, '', fetchBtn);
    this.rows('library').append(
      what,
      row('shadow library lags third party warranty', W.cautionLabel, '', caution),
      row('shadow library folder', W.folderLabel, W.folderNote, useBox),
      row('shadow library zip archive android import', W.zipLabel, W.zipNote, zipBox),
      fetchRow,
      row('shadow library remove', W.removeLabel, W.removeNote, remove),
    );
    let status: ShadowStatus | null = null;
    let timer = 0;
    const paint = (s: ShadowStatus): void => {
      status = s;
      setText(state, s.installed ? fill(W.inUse, { files: String(s.files), folder: s.folder ?? '' }) : s.fetch.running ? W.fetching : s.fetch.error ? fill(W.failed, { why: s.fetch.error }) : W.none);
      if (document.activeElement !== shadowFolder && s.installed && s.folder && shadowFolder.value !== s.folder) shadowFolder.value = s.folder;
      setText(q(what, '.ui-pref-note'), s.card.what);
      setHidden(q(what, '.ui-pref-note'), false);
      setText(caution, `${s.card.caution} ${s.card.attribution}`);
      setText(q(fetchRow, '.ui-pref-note'), `${s.card.consent} ${s.card.address} (${s.card.licence})`);
      setHidden(q(fetchRow, '.ui-pref-note'), false);
      fetchBtn.disabled = s.fetch.running;
      remove.disabled = !s.installed || s.fetch.running;
      window.clearTimeout(timer);
      if (s.fetch.running) timer = window.setTimeout(refresh, 1000);
    };
    const refresh = (): void => { void api.shadow().then(paint, () => undefined); };
    shadowUse.addEventListener('click', () => {
      const path = shadowFolder.value.trim();
      if (!path) { shadowFolder.focus(); return; }
      void api.shadowUse(path).then((s) => { notice(W.found, 'ok'); paint(s); }, noticeError);
    });
    shadowFolder.addEventListener('keydown', (e) => { if (e.key === 'Enter') shadowUse.click(); });
    zipBtn.addEventListener('click', () => zipPick.click());
    zipPick.addEventListener('change', () => {
      const file = zipPick.files?.[0];
      zipPick.value = '';
      if (!file) return;
      zipBtn.disabled = true;
      void api.shadowArchive(file).then((s) => { notice(W.zipAdded, 'ok'); paint(s); void library.refresh(); }, noticeError).finally(() => { zipBtn.disabled = false; });
    });
    fetchBtn.addEventListener('click', () => {
      const s = status;
      if (!s) return;
      fetchBtn.disabled = true;
      void api.shadowFetch(s.card.address, s.card.licence).then(refresh, (err: unknown) => { noticeError(err); fetchBtn.disabled = false; });
    });
    remove.addEventListener('click', () => { void api.shadowRemove().then((s) => { notice(W.removed, 'ok'); paint(s); }, noticeError); });
    refresh();
  }

  private filter(): void {
    const words = this.search.value.toLowerCase().split(/\s+/).filter(Boolean);
    for (const p of PAGES) {
      const page = this.pages.get(p) as HTMLElement;
      let any = false;
      for (const r of Array.from(page.querySelectorAll<HTMLElement>('.ui-pref-row, .ui-pref-key'))) {
        const hit = r.dataset.off !== 'true' && words.every((w) => (r.dataset.words ?? '').includes(w));
        setHidden(r, !hit);
        any ||= hit;
      }
      setHidden(page, words.length ? !any : p !== this.page);
      setHidden(this.tabs.get(p) as HTMLElement, words.length > 0 && !any);
    }
  }

  show(p: Page): void {
    this.page = p;
    if (this.isOpen) this.onShowPage.get(p)?.();
    for (const [name, tab] of this.tabs) tab.setAttribute('aria-selected', String(name === p));
    settleRoving([...this.tabs.values()], this.tabs.get(p));
    this.filter();
    this.queueWire();
  }

  openAt(page?: Page): void {
    this.paintKeys();
    void library.refresh();
    this.search.value = '';
    this.open(this.search);
    this.toSpot();
    this.show(page ?? this.page);
    this.queueWire();
  }
}

let prefs: Preferences | null = null;

commands.add({
  id: 'prefs.open',
  title: T.cmd.title,
  summary: T.cmd.summary,
  icon: 'gear',
  group: S.group.edit,
  keys: 'Mod+,',
  run: () => { prefs ??= new Preferences(); prefs.openAt(); },
}, {
  id: 'prefs.space',
  title: T.space.cmd.title,
  summary: T.space.cmd.summary,
  icon: 'cube',
  group: S.group.view,
  run: () => openPreferences('space'),
}, {
  id: 'workspace.customise',
  title: MP.pageCmd.title,
  summary: MP.pageCmd.summary,
  icon: 'columns',
  group: S.group.window,
  run: () => openPreferences('workspace'),
});

commands.add({
  id: 'prefs.providers',
  title: A.providers.cmd.title,
  summary: A.providers.cmd.summary,
  icon: 'assistant',
  group: S.group.edit,
  run: () => openPreferences('providers'),
});

export function openPreferences(page?: Page): void {
  prefs ??= new Preferences();
  prefs.openAt(page);
}
