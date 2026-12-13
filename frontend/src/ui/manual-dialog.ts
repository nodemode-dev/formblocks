import '../styles/manual.css';
import { api } from '../io/api';
import { askFolder, inDesktop } from '../io/dialog';
import { commands, type WindowCommand } from './commands';
import { Dialog } from './dialogs';
import { docStore } from './doc-store';
import { el, q, setDisabled, setHidden, setText, store, stored } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { S, fill } from './strings';

const T = S.manual;
const KEY = 'formblocks.manual';

interface Style { id: string; name: string; description: string; page: number[]; steps_per_page: number; colours: Record<'paper' | 'ink' | 'accent' | 'tint', string> }
interface Styles { styles: Style[]; formdesign: string | null }
interface Made { manuals: Array<{ style: string; folder: string }>; folder: string; steps: number }
interface Kept { style: string; view: string; formdesign: boolean; folder: string; animation?: string }

const FIRST: Kept = { style: 'classic', view: 'corner', formdesign: true, folder: '', animation: '' };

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
  private readonly note = el<HTMLParagraphElement>('<p class="ui-note ui-man-note"></p>');
  private readonly make = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.make}</button>`);
  private styles: Styles | null = null;
  private busy = false;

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
    setHidden(this.choose, !inDesktop());
    this.body.append(row(T.style, this.gallery), allRow, row(T.titleLabel, this.named), row(T.view, this.view), row(T.animation, this.animation), row(T.folder, file), this.fdRow, this.note);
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
    this.open(this.make);
    this.paint();
  }

  override close(): void {
    if (this.busy) return;
    super.close();
  }

  private paint(): void {
    const found = Boolean(this.styles?.formdesign);
    setDisabled(this.fd, !found || this.busy);
    if (!found) this.fd.checked = false;
    this.gallery.classList.toggle('ui-man-off', this.all.checked);
    if (!this.busy) setText(this.note, found ? (this.all.checked ? T.allNote : '') : T.formdesignMissing);
    setDisabled(this.make, this.busy || docStore.state.steps < 1);
  }

  private async chooseFolder(): Promise<void> {
    const asked = await askFolder(T.title);
    if (asked.kind === 'path') this.folder.value = asked.path;
  }

  private async run(): Promise<void> {
    if (this.busy) return;
    let folder = this.folder.value.trim();
    if (!folder && inDesktop()) {
      await this.chooseFolder();
      folder = this.folder.value.trim();
    }
    if (!folder) { setText(this.note, T.needFolder); this.folder.focus(); return; }
    const chosen = this.gallery.querySelector<HTMLInputElement>('input:checked')?.value ?? 'classic';
    const style = this.all.checked ? 'all' : chosen;
    store(KEY, JSON.stringify({ style, view: this.view.value, formdesign: this.fd.checked, folder, animation: this.animation.value } satisfies Kept));
    const params: Record<string, unknown> = { folder, style, view: this.view.value, formats: this.fd.checked ? ['html', 'formdesign'] : ['html'] };
    if (this.animation.value) params.animation = this.animation.value;
    const title = this.named.value.trim();
    if (title) params.title = title;
    this.busy = true;
    this.paint();
    setText(this.note, fill(T.making, { steps: docStore.state.steps }));
    try {
      const made = (await api.runLong('manual.make', params)).result as Made;
      const name = this.styles?.styles.find((s) => s.id === chosen)?.name ?? chosen;
      notice(made.manuals.length > 1 ? fill(T.made, { count: made.manuals.length, folder: made.folder }) : fill(T.madeOne, { style: name, folder: made.folder }), 'ok');
      this.busy = false;
      this.close();
    } catch (err) {
      noticeError(err);
      setText(this.note, err instanceof Error ? err.message : String(err));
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
