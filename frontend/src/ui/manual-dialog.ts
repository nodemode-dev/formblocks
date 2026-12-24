import '../styles/manual.css';
import { api } from '../io/api';
import { askFolder, canAsk, savedIn, systemPlaces } from '../io/dialog';
import { baseName } from '../io/recent';
import { commands, type WindowCommand } from './commands';
import { Dialog } from './dialogs';
import { docStore } from './doc-store';
import { el, q, setClass, setDisabled, setHidden, setText, store, stored } from './dom';
import { findFormDesign, formDesign, formDesignLine, onFormDesign, openInFormDesign } from './formdesign-status';
import { FD } from './formdesign-strings';
import { icon } from './icons';
import { ManualLayoutPanel } from './manual-layout';
import { notice, noticeError } from './notice';
import { S, fill } from './strings';

const T = S.manual;
const KEY = 'formblocks.manual';

interface Style { id: string; name: string; description: string; page: number[]; steps_per_page: number; colours: Record<'paper' | 'ink' | 'accent' | 'tint', string>; custom?: boolean; values?: Record<string, unknown> }
interface Styles { styles: Style[]; formdesign: string | null; default?: string }
interface Made { manuals: Array<{ style: string; folder: string; formdesign?: { error?: string; warnings?: string[] } }>; folder: string; steps: number }
interface Kept { style: string; view: string; formdesign: boolean; folder: string; animation?: string }
interface Sources { found: boolean; brands: Array<{ name: string }>; templates: Array<{ id: string; name: string }> }

const FIRST: Kept = { style: 'instruction', view: 'corner', formdesign: true, folder: '', animation: '' };
const COLOURS = ['paper', 'ink', 'accent', 'tint', 'light', 'highlight'] as const;
const PAGE_SIZES: Record<string, number[]> = { letter: [612, 792], 'letter-wide': [792, 612], a4: [595, 842], 'a4-wide': [842, 595], a6: [298, 420], square: [612, 612], screen: [960, 540] };
const SWITCHES = ['outline', 'fade', 'explode', 'final_views'] as const;
const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

function choice(values: Record<string, string>, label: string): HTMLSelectElement {
  const s = el<HTMLSelectElement>(`<select class="ui-input" aria-label="${label}"></select>`);
  for (const [v, words] of Object.entries(values)) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = words;
    s.append(o);
  }
  return s;
}

function kept(): Kept {
  try {
    return { ...FIRST, ...(JSON.parse(stored(KEY) ?? '{}') as Partial<Kept>) };
  } catch {
    return { ...FIRST };
  }
}

function card(s: Style): HTMLElement {
  const c = el(`<label class="ui-man-card"><input type="radio" name="man-style"><span class="ui-man-face"><span class="ui-man-page"><span class="ui-man-num"></span><span class="ui-man-box"></span><span class="ui-man-pic"></span></span><span class="ui-man-name"></span></span></label>`);
  const input = q<HTMLInputElement>(c, 'input');
  input.value = s.id;
  const page = q(c, '.ui-man-page');
  for (const k of ['paper', 'ink', 'accent', 'tint'] as const) {
    const v = s.colours?.[k];
    if (v) page.style.setProperty(`--man-${k}`, v);
  }
  page.style.setProperty('--man-aspect', `${s.page[0]} / ${s.page[1]}`);
  setText(q(c, '.ui-man-num'), '1');
  setText(q(c, '.ui-man-name'), s.name);
  c.title = `${s.description} ${s.steps_per_page > 1 ? fill(T.perPage, { n: s.steps_per_page }) : T.onePage}.`;
  return c;
}

class ManualDialog extends Dialog {
  private readonly gallery = el('<div class="ui-man-gallery" role="radiogroup"></div>');
  private readonly all = el<HTMLInputElement>('<input type="checkbox">');
  private readonly named = el<HTMLInputElement>(`<input class="ui-input" type="text" maxlength="120" spellcheck="false" placeholder="${T.titlePlaceholder}" aria-label="${T.titleLabel}">`);
  private readonly view = el<HTMLSelectElement>(`<select class="ui-input" aria-label="${T.view}"></select>`);
  private readonly animation = el<HTMLSelectElement>(`<select class="ui-input" aria-label="${T.animation}" title="${T.animationNote}"><option value="">${T.animationNone}</option></select>`);
  private readonly folder = el<HTMLInputElement>(`<input class="ui-input ui-path-input" type="text" spellcheck="false" autocomplete="off" placeholder="${T.folderPlaceholder}" aria-label="${T.folder}">`);
  private readonly choose = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" title="${T.choose}" aria-label="${T.choose}">${icon('folder')}</button>`);
  private readonly fd = el<HTMLInputElement>('<input type="checkbox">');
  private readonly fdRow = el(`<label class="ui-man-row ui-man-check"><span class="ui-man-label">${T.formdesign}</span><span class="ui-man-switch"></span></label>`);
  private readonly fdLine = el('<div class="ui-note ui-man-fdline" role="status"></div>');
  private readonly fdFind = el<HTMLButtonElement>(`<button class="ui-btn" type="button" title="${FD.findHint}">${FD.find}</button>`);
  private readonly fdOpen = el<HTMLButtonElement>(`<button class="ui-btn" type="button" title="${FD.openHint}">${FD.open}</button>`);
  private readonly note = el<HTMLParagraphElement>('<p class="ui-note ui-man-note"></p>');
  private readonly make = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.make}</button>`);
  private readonly custom = el<HTMLDetailsElement>(`<details class="ui-man-custom"><summary class="ui-man-sum">${T.customise}</summary><div class="ui-man-custom-body"></div></details>`);
  private readonly styleName = el<HTMLInputElement>(`<input class="ui-input" type="text" maxlength="60" spellcheck="false" placeholder="${T.styleNamePlaceholder}" aria-label="${T.styleName}">`);
  private readonly colours = new Map<string, HTMLInputElement>(COLOURS.map((k) => [k, el<HTMLInputElement>(`<input class="ui-man-colour" type="color" aria-label="${T.colourNames[k] ?? k}" title="${T.colourNames[k] ?? k}">`)]));
  private readonly pageSize = choice(T.pages, T.pageSize);
  private readonly perPage = el<HTMLInputElement>(`<input class="ui-input ui-man-num-input" type="number" min="1" max="6" step="1" aria-label="${T.perPageLabel}">`);
  private readonly numberLook = choice(T.numbers, T.numberLabel);
  private readonly calloutLook = choice(T.calloutLooks, T.calloutLabel);
  private readonly calloutPlace = choice(T.calloutPlaces, T.calloutLabel);
  private readonly projection = choice(T.projections, T.pictureLabel);
  private readonly look = choice(T.looks, T.pictureLabel);
  private readonly switches = new Map<string, HTMLInputElement>(SWITCHES.map((k) => [k, el<HTMLInputElement>('<input type="checkbox">')]));
  private readonly from = el<HTMLSelectElement>(`<select class="ui-input" aria-label="${T.fromFormdesign}"><option value="">${T.fromPick}</option></select>`);
  private readonly useFrom = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.useFrom}</button>`);
  private readonly saveStyle = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.saveStyle}</button>`);
  private readonly deleteStyle = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.deleteStyle}</button>`);
  private readonly layout = new ManualLayoutPanel();
  private styles: Styles | null = null;
  private sources: Sources | null = null;
  private filled = '';
  private busy = false;
  private told = '';

  constructor() {
    super(T.title, 'manual');
    for (const [v, label] of Object.entries(T.views)) {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = label;
      this.view.append(o);
    }
    const allRow = el(`<label class="ui-man-row ui-man-check"><span class="ui-man-label"></span><span class="ui-man-switch"></span></label>`);
    q(allRow, '.ui-man-switch').append(this.all, el(`<span>${T.all}</span>`));
    q(this.fdRow, '.ui-man-switch').append(this.fd, el(`<span>${T.formdesignOn}</span>`));
    const row = (label: string, ...kids: HTMLElement[]): HTMLElement => {
      const r = el(`<div class="ui-man-row"><span class="ui-man-label"></span><div class="ui-man-field"></div></div>`);
      setText(q(r, '.ui-man-label'), label);
      q(r, '.ui-man-field').append(...kids);
      return r;
    };
    const file = el('<div class="ui-man-file"></div>');
    file.append(this.folder, this.choose);
    setHidden(this.choose, !canAsk());
    const fileRow = row(T.folder, file);
    setHidden(fileRow, systemPlaces());
    const swatches = el('<div class="ui-man-swatches"></div>');
    for (const [k, input] of this.colours) {
      const s = el(`<label class="ui-man-swatch"><span></span></label>`);
      setText(q(s, 'span'), T.colourNames[k] ?? k);
      s.prepend(input);
      swatches.append(s);
    }
    const ticks = el('<div class="ui-man-ticks"></div>');
    for (const [k, input] of this.switches) {
      const t = el('<label class="ui-man-switch"><span></span></label>');
      setText(q(t, 'span'), T.switches[k] ?? k);
      t.prepend(input);
      ticks.append(t);
    }
    const pair = (...kids: HTMLElement[]): HTMLElement => {
      const p = el('<div class="ui-man-pair"></div>');
      p.append(...kids);
      return p;
    };
    const fdBox = el('<div class="ui-man-fd"></div>');
    fdBox.append(this.fdLine, this.fdFind, this.fdOpen);
    const fromRow = pair(this.from, this.useFrom);
    const actions = el('<div class="ui-man-actions"></div>');
    actions.append(this.deleteStyle, this.saveStyle);
    q(this.custom, '.ui-man-custom-body').append(
      el(`<p class="ui-note ui-man-custom-note">${T.customiseNote}</p>`),
      row(T.styleName, this.styleName), row(T.colours, swatches), row(T.pageSize, pair(this.pageSize, this.perPage)),
      row(T.numberLabel, this.numberLook), row(T.calloutLabel, pair(this.calloutLook, this.calloutPlace)), row(T.pictureLabel, pair(this.projection, this.look)),
      row('', ticks), row(T.fromFormdesign, fromRow), actions,
    );
    this.body.append(row(T.style, this.gallery), allRow, this.custom, this.layout.root, row(T.titleLabel, this.named), row(T.view, this.view), row(T.animation, this.animation), fileRow, this.fdRow, row('', fdBox), this.note);
    onFormDesign(() => this.paint());
    this.fdFind.addEventListener('click', () => { void findFormDesign(); });
    this.fdOpen.addEventListener('click', () => { void openInFormDesign(); });
    this.gallery.addEventListener('change', () => this.fillFrom(this.chosen()));
    this.saveStyle.addEventListener('click', () => { void this.save(); });
    this.deleteStyle.addEventListener('click', () => { void this.remove(); });
    this.useFrom.addEventListener('click', () => { void this.fromFormdesign(); });
    this.custom.addEventListener('toggle', () => { if (this.custom.open) void this.loadSources(); });
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    this.foot.append(cancel, this.make);
    cancel.addEventListener('click', () => this.close());
    this.body.addEventListener('change', () => this.paint());
    this.choose.addEventListener('click', () => { void this.chooseFolder(); });
    this.make.addEventListener('click', () => { void this.run(); });
    this.folder.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void this.run(); } });
  }

  async present(): Promise<void> {
    if (!this.styles) {
      try {
        this.styles = (await api.run('manual.styles', {})).result as Styles;
      } catch (err) {
        noticeError(err);
        return;
      }
      for (const s of this.styles.styles) this.gallery.append(card(s));
      try {
        const kinds = ((await api.run('play.kinds', {})).result as { kinds: Array<{ id: string; name: string }> }).kinds;
        for (const k of kinds) {
          const o = document.createElement('option');
          o.value = k.id;
          o.textContent = k.name;
          this.animation.append(o);
        }
      } catch {
        this.animation.disabled = true;
      }
    }
    const k = kept();
    const pickStyle = this.gallery.querySelector<HTMLInputElement>(`input[value="${k.style}"]`) ?? this.gallery.querySelector<HTMLInputElement>('input');
    if (pickStyle) pickStyle.checked = true;
    this.all.checked = k.style === 'all';
    this.view.value = k.view in T.views ? k.view : 'corner';
    this.fd.checked = k.formdesign;
    this.animation.value = this.animation.querySelector(`option[value="${k.animation ?? ''}"]`) ? k.animation ?? '' : '';
    if (!this.folder.value) this.folder.value = k.folder;
    setText(this.note, '');
    this.fillFrom(this.chosen());
    this.told = '';
    this.layout.attach();
    void findFormDesign();
    this.open(this.make);
    this.paint();
  }

  private chosen(): Style | null {
    const id = this.gallery.querySelector<HTMLInputElement>('input:checked')?.value;
    return this.styles?.styles.find((s) => s.id === id) ?? null;
  }

  private fillFrom(s: Style | null): void {
    if (!s || this.filled === s.id) { this.paint(); return; }
    this.filled = s.id;
    const v = s.values ?? {};
    const palette = (v['palette'] ?? {}) as Record<string, string>;
    for (const [k, input] of this.colours) {
      const value = k === 'highlight' ? String(v['highlight'] ?? '#e3000b') : palette[k];
      if (value && /^#[0-9a-f]{6}$/i.test(value)) input.value = value.toLowerCase();
    }
    this.styleName.value = s.custom ? s.name : '';
    const page = (v['page'] as number[] | undefined) ?? s.page;
    this.pageSize.value = Object.entries(PAGE_SIZES).find(([, size]) => Math.abs((size[0] ?? 0) - (page[0] ?? 0)) < 1 && Math.abs((size[1] ?? 0) - (page[1] ?? 0)) < 1)?.[0] ?? 'letter';
    this.perPage.value = String(s.steps_per_page);
    this.numberLook.value = String(v['number'] ?? 'big');
    this.calloutLook.value = String(v['callout_look'] ?? 'pictures');
    this.calloutPlace.value = String(v['callout'] ?? 'top-left');
    this.projection.value = String(v['projection'] ?? 'orthographic');
    this.look.value = String(v['look'] ?? 'shaded');
    for (const [k, input] of this.switches) input.checked = v[k] !== false;
    this.paint();
  }

  private valuesOut(): Record<string, unknown> {
    const palette: Record<string, string> = {};
    for (const k of ['paper', 'ink', 'accent', 'tint', 'light']) {
      const input = this.colours.get(k);
      if (input) palette[k] = input.value;
    }
    const per = Math.min(6, Math.max(1, Math.round(Number(this.perPage.value) || 1)));
    const out: Record<string, unknown> = {
      palette, highlight: this.colours.get('highlight')?.value ?? '#e3000b', page: this.pageSize.value, per_page: per, columns: per >= 4 ? 2 : 1,
      number: this.numberLook.value, callout_look: this.calloutLook.value, callout: this.calloutPlace.value, projection: this.projection.value, look: this.look.value,
    };
    for (const [k, input] of this.switches) out[k] = input.checked;
    return out;
  }

  private async reloadStyles(pick: string): Promise<void> {
    const next = (await api.run('manual.styles', {})).result as Styles;
    this.styles = next;
    const cards = new Map([...this.gallery.querySelectorAll<HTMLInputElement>('input')].map((i) => [i.value, i.closest<HTMLElement>('.ui-man-card')]));
    for (const s of next.styles) {
      const old = cards.get(s.id);
      const fresh = card(s);
      if (old) old.replaceWith(fresh);
      else this.gallery.append(fresh);
      cards.delete(s.id);
    }
    for (const gone of cards.values()) gone?.remove();
    const input = this.gallery.querySelector<HTMLInputElement>(`input[value="${pick}"]`) ?? this.gallery.querySelector<HTMLInputElement>('input');
    if (input) input.checked = true;
    this.filled = '';
    this.fillFrom(this.chosen());
  }

  private async save(): Promise<void> {
    const name = this.styleName.value.trim();
    if (!name) { setText(this.note, T.needName); this.styleName.focus(); return; }
    const base = this.chosen();
    const id = slug(name) || 'my-style';
    try {
      await api.run('manual.style_save', { id, name, based_on: base?.custom ? base.values?.['based_on'] ?? 'instruction' : base?.id ?? 'instruction', values: this.valuesOut() });
      await this.reloadStyles(id);
      notice(fill(T.saved, { name }), 'ok');
    } catch (err) {
      noticeError(err);
    }
  }

  private async remove(): Promise<void> {
    const s = this.chosen();
    if (!s?.custom) return;
    try {
      await api.run('manual.style_delete', { id: s.id });
      await this.reloadStyles(this.styles?.default ?? 'instruction');
      notice(fill(T.deleted, { name: s.name }), 'ok');
    } catch (err) {
      noticeError(err);
    }
  }

  private async loadSources(): Promise<void> {
    if (this.sources) return;
    try {
      this.sources = (await api.run('manual.formdesign_sources', {})).result as Sources;
    } catch {
      this.sources = { found: false, brands: [], templates: [] };
    }
    const groups: Array<[string, Array<{ value: string; label: string }>]> = [
      [T.brandGroup, this.sources.brands.map((b) => ({ value: `brand:${b.name}`, label: b.name }))],
      [T.templateGroup, this.sources.templates.map((t) => ({ value: `template:${t.id}`, label: t.name }))],
    ];
    for (const [label, list] of groups) {
      if (!list.length) continue;
      const g = document.createElement('optgroup');
      g.label = label;
      for (const item of list) {
        const o = document.createElement('option');
        o.value = item.value;
        o.textContent = item.label;
        g.append(o);
      }
      this.from.append(g);
    }
    const none = this.from.options[0];
    if (none && !this.sources.brands.length && !this.sources.templates.length) none.textContent = T.fromNone;
    this.paint();
  }

  private async fromFormdesign(): Promise<void> {
    const [kind, ...rest] = this.from.value.split(':');
    const value = rest.join(':');
    if (!value) return;
    const name = this.styleName.value.trim() || value;
    const id = slug(name) || 'formdesign-style';
    const base = this.chosen();
    try {
      await api.run('manual.style_from_formdesign', { id, name, [kind === 'brand' ? 'brand' : 'template']: value, based_on: base?.custom ? 'instruction' : base?.id ?? 'instruction' });
      await this.reloadStyles(id);
      notice(fill(T.saved, { name }), 'ok');
    } catch (err) {
      noticeError(err);
    }
  }

  override close(): void {
    if (this.busy) return;
    this.layout.detach();
    super.close();
  }

  private paint(): void {
    const known = formDesign();
    const found = known ? known.can_make : Boolean(this.styles?.formdesign);
    setDisabled(this.fd, !found || this.busy);
    setText(this.fdLine, formDesignLine());
    setClass(this.fdLine, 'is-bad', Boolean(known?.reason));
    setDisabled(this.fdOpen, this.busy || !known?.can_open || !known.last);
    setDisabled(this.fdFind, this.busy);
    this.gallery.classList.toggle('ui-man-off', this.all.checked);
    this.layout.setBusy(this.busy);
    if (!this.busy) setText(this.note, this.told || (this.all.checked ? T.allNote : ''));
    setDisabled(this.make, this.busy || docStore.state.steps < 1);
    setDisabled(this.deleteStyle, this.busy || !this.chosen()?.custom);
    setDisabled(this.saveStyle, this.busy);
    setDisabled(this.useFrom, this.busy || !this.from.value);
  }

  private async chooseFolder(): Promise<void> {
    const asked = await askFolder(T.title);
    if (asked.kind === 'path') this.folder.value = asked.path;
  }

  private async run(): Promise<void> {
    if (this.busy) return;
    const sheets = systemPlaces();
    let folder = sheets ? '' : this.folder.value.trim();
    if (sheets) {
      const asked = await askFolder(T.title, this.named.value.trim() || baseName(docStore.state.path ?? '').replace(/\.\w+$/, '') || T.title);
      if (asked.kind !== 'path') return;
      folder = asked.path;
    } else if (!folder && canAsk()) {
      await this.chooseFolder();
      folder = this.folder.value.trim();
    }
    if (!folder) { setText(this.note, T.needFolder); this.folder.focus(); return; }
    const chosen = this.gallery.querySelector<HTMLInputElement>('input:checked')?.value ?? 'instruction';
    const style = this.all.checked ? 'all' : chosen;
    store(KEY, JSON.stringify({ style, view: this.view.value, formdesign: this.fd.checked, folder: sheets ? '' : folder, animation: this.animation.value } satisfies Kept));
    const params: Record<string, unknown> = { folder, style, view: this.view.value, formats: this.fd.checked && !this.fd.disabled ? ['html', 'formdesign'] : ['html'] };
    if (this.animation.value) params.animation = this.animation.value;
    const title = this.named.value.trim();
    if (title) params.title = title;
    this.busy = true;
    this.told = '';
    this.paint();
    setText(this.note, fill(T.making, { steps: docStore.state.steps }));
    try {
      const made = (await api.runLong('manual.make', params)).result as Made;
      const name = this.styles?.styles.find((s) => s.id === chosen)?.name ?? chosen;
      const at = sheets ? await savedIn(folder) : made.folder;
      notice(made.manuals.length > 1 ? fill(T.made, { count: made.manuals.length, folder: at }) : fill(T.madeOne, { style: name, folder: at }), 'ok');
      this.busy = false;
      const told = made.manuals.flatMap((m) => [m.formdesign?.error, ...(m.formdesign?.warnings ?? [])]).filter((t): t is string => Boolean(t));
      if (told.length) {
        await findFormDesign();
        this.told = [...new Set(told)].join(' ');
      } else this.close();
    } catch (err) {
      noticeError(err);
      this.told = err instanceof Error ? err.message : String(err);
    } finally {
      this.busy = false;
      this.paint();
    }
  }
}

let dialog: ManualDialog | null = null;

export function openManual(): void {
  dialog ??= new ManualDialog();
  void dialog.present();
}

const cmd: WindowCommand = { id: 'file.manual', title: T.cmd.title, summary: T.cmd.summary, icon: 'book', group: S.group.file, keys: 'Mod+Shift+M', run: openManual };
commands.add(cmd);
