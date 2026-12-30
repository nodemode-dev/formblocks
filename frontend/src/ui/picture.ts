import { askFolder, askSave, canAsk, savedAt, savedIn, systemPlaces } from '../io/dialog';
import { baseName } from '../io/recent';
import { awake } from './awake';
import { commands, type WindowCommand } from './commands';
import { mayReplace } from './confirm';
import { Dialog } from './dialogs';
import { docStore } from './doc-store';
import { el, q, setDisabled, setHidden, setText, store, stored } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { SIDE_MAX, SIDE_MIN, drawn, inShape, pictureEye, viewSize, writePicture, type PictureSpec } from './picture-core';
import { onShellMounted } from './shell';
import { S, fill } from './strings';
import '../styles/picture.css';

const T = S.picture;
const KEY = 'formblocks.picture';

type SizeChoice = 'view' | 'x2' | 'x4' | 'custom';
type Background = PictureSpec['background'];
type StepChoice = 'shown' | 'all';

interface Kept { size: SizeChoice; width: number; height: number; background: Background; ground: boolean; step: StepChoice }

const FIRST: Kept = { size: 'view', width: 1920, height: 1080, background: 'scene', ground: true, step: 'shown' };
const SCALE: Record<Exclude<SizeChoice, 'custom'>, number> = { view: 1, x2: 2, x4: 4 };

function kept(): Kept {
  try {
    const v = JSON.parse(stored(KEY) ?? '{}') as Partial<Kept>;
    return { ...FIRST, ...v };
  } catch {
    return { ...FIRST };
  }
}

function radios<V extends string>(name: string, label: string, options: Array<[V, string]>): HTMLElement {
  const group = el(`<div class="ui-pic-row" role="radiogroup"><span class="ui-pic-label"></span><div class="ui-pic-choices"></div></div>`);
  setText(q(group, '.ui-pic-label'), label);
  group.setAttribute('aria-label', label);
  const holder = q(group, '.ui-pic-choices');
  for (const [value, text] of options) {
    const opt = el(`<label class="ui-pic-choice"><input type="radio" name="${name}" value="${value}"><span></span></label>`);
    setText(q(opt, 'span'), text);
    holder.append(opt);
  }
  return group;
}

function picked<V extends string>(root: HTMLElement, name: string): V {
  return (root.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value ?? '') as V;
}

function pick(root: HTMLElement, name: string, value: string): void {
  const input = root.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`);
  if (input) input.checked = true;
}

function suggested(): string {
  const path = docStore.state.path;
  if (!path) return '';
  return path.replace(/\.(fblk|ldr|mpd|dat|io|zip)$/i, '') + '.png';
}

class PictureDialog extends Dialog {
  private readonly sizes = radios<SizeChoice>('pic-size', T.size, [['view', T.sizes.view], ['x2', T.sizes.x2], ['x4', T.sizes.x4], ['custom', T.sizes.custom]]);
  private readonly width = el<HTMLInputElement>(`<input class="ui-input ui-pic-num" type="number" min="${SIDE_MIN}" max="${SIDE_MAX}" step="1" aria-label="${T.width}">`);
  private readonly height = el<HTMLInputElement>(`<input class="ui-input ui-pic-num" type="number" min="${SIDE_MIN}" max="${SIDE_MAX}" step="1" aria-label="${T.height}">`);
  private readonly backgrounds = radios<Background>('pic-bg', T.background, [['scene', T.backgrounds.scene], ['white', T.backgrounds.white], ['transparent', T.backgrounds.transparent]]);
  private readonly ground = el<HTMLInputElement>('<input type="checkbox">');
  private readonly steps = radios<StepChoice>('pic-step', T.step, [['shown', ''], ['all', T.steps.all]]);
  private readonly path = el<HTMLInputElement>(`<input class="ui-input ui-path-input" type="text" spellcheck="false" autocomplete="off" placeholder="${T.placeholder}" aria-label="${T.file}">`);
  private readonly choose = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" title="${T.choose}" aria-label="${T.choose}">${icon('folder')}</button>`);
  private readonly note = el<HTMLParagraphElement>('<p class="ui-note ui-pic-note"></p>');
  private readonly each = el<HTMLButtonElement>(`<button class="ui-btn" type="button" title="${T.eachTitle}">${T.each}</button>`);
  private readonly copy = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.copy}</button>`);
  private readonly save = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.save}</button>`);
  private busy = false;
  private agreed = '';
  onFrame: (aspect: number | null) => void = () => undefined;

  constructor() {
    super(T.title, 'picture');
    const typed = el(`<div class="ui-pic-row"><span class="ui-pic-label"></span><div class="ui-pic-size"></div></div>`);
    const size = q(typed, '.ui-pic-size');
    size.append(this.width, el(`<span class="ui-pic-by">${T.by}</span>`), this.height);
    const groundRow = el(`<label class="ui-pic-row ui-pic-check"><span class="ui-pic-label">${T.groundLabel}</span><span class="ui-pic-switch"></span></label>`);
    q(groundRow, '.ui-pic-switch').append(this.ground, el(`<span>${T.ground}</span>`));
    const file = el(`<div class="ui-pic-row"><span class="ui-pic-label">${T.file}</span><div class="ui-pic-file"></div></div>`);
    q(file, '.ui-pic-file').append(this.path, this.choose);
    setHidden(this.choose, !canAsk());
    setHidden(file, systemPlaces());
    this.body.append(this.sizes, typed, this.backgrounds, groundRow, this.steps, file, this.note);
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    this.foot.append(cancel, this.each, this.copy, this.save);
    cancel.addEventListener('click', () => this.close());
    this.body.addEventListener('change', () => this.paint());
    this.width.addEventListener('input', () => this.paint());
    this.height.addEventListener('input', () => this.paint());
    this.choose.addEventListener('click', () => { void this.chooseFile(); });
    this.save.addEventListener('click', () => { void this.saveOne(); });
    this.copy.addEventListener('click', () => { void this.copyOne(); });
    this.each.addEventListener('click', () => { void this.saveEach(); });
    this.path.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void this.saveOne(); } });
    setHidden(this.copy, typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write);
  }

  show(): void {
    const k = kept();
    pick(this.sizes, 'pic-size', k.size);
    pick(this.backgrounds, 'pic-bg', k.background);
    pick(this.steps, 'pic-step', k.step);
    this.ground.checked = k.ground;
    this.width.value = String(k.width);
    this.height.value = String(k.height);
    if (!systemPlaces() && (!this.path.value || this.path.dataset.auto === '1')) {
      this.path.value = suggested();
      this.path.dataset.auto = '1';
    }
    this.agreed = '';
    setText(this.note, '');
    this.paint();
    this.open(this.save);
    this.paint();
  }

  override close(): void {
    if (this.busy) return;
    this.onFrame(null);
    super.close();
  }

  private sizeNow(): { width: number; height: number } | null {
    const choice = picked<SizeChoice>(this.sizes, 'pic-size');
    if (choice !== 'custom') return inShape(viewSize(SCALE[choice] ?? 1));
    const w = Number(this.width.value);
    const h = Number(this.height.value);
    const ok = (n: number): boolean => Number.isInteger(n) && n >= SIDE_MIN && n <= SIDE_MAX;
    return ok(w) && ok(h) ? { width: w, height: h } : null;
  }

  private paint(): void {
    const s = docStore.state;
    const shown = this.steps.querySelector<HTMLElement>('input[value="shown"] + span');
    setText(shown, fill(T.steps.shown, { step: s.step, steps: s.steps }));
    const custom = picked<SizeChoice>(this.sizes, 'pic-size') === 'custom';
    setDisabled(this.width, !custom || this.busy);
    setDisabled(this.height, !custom || this.busy);
    const size = this.sizeNow();
    if (!custom && size) {
      this.width.value = String(size.width);
      this.height.value = String(size.height);
    }
    if (!this.busy) setText(this.note, size ? '' : fill(T.badSize, { min: SIDE_MIN, max: SIDE_MAX }));
    for (const b of [this.save, this.copy, this.each]) setDisabled(b, !size || this.busy);
    this.onFrame(size && this.isOpen && (custom || !pictureEye()) ? size.width / size.height : null);
  }

  private spec(step: PictureSpec['step']): PictureSpec | null {
    const size = this.sizeNow();
    if (!size) return null;
    const choice = picked<SizeChoice>(this.sizes, 'pic-size');
    const k: Kept = { size: choice, width: Number(this.width.value), height: Number(this.height.value), background: picked<Background>(this.backgrounds, 'pic-bg'), ground: this.ground.checked, step: picked<StepChoice>(this.steps, 'pic-step') };
    if (choice !== 'custom') { k.width = kept().width; k.height = kept().height; }
    store(KEY, JSON.stringify(k));
    return { ...size, background: k.background, ground: k.ground, step, view: 'current', pose: pictureEye()?.pose ?? null };
  }

  private chosenStep(): PictureSpec['step'] {
    return picked<StepChoice>(this.steps, 'pic-step') === 'all' ? 'all' : 'shown';
  }

  private async chooseFile(): Promise<void> {
    const asked = await askSave(T.title, [{ name: 'PNG', extensions: ['png'] }], this.path.value || undefined);
    if (asked.kind === 'path') {
      this.path.value = asked.path;
      this.path.dataset.auto = '0';
      this.agreed = asked.path;
    }
  }

  private async target(): Promise<string | null> {
    if (systemPlaces()) {
      const asked = await askSave(T.title, [{ name: 'PNG', extensions: ['png'] }], suggested() || undefined);
      if (asked.kind !== 'path') return null;
      return /\.png$/i.test(asked.path) ? asked.path : `${asked.path}.png`;
    }
    let path = this.path.value.trim();
    if (!path && canAsk()) {
      await this.chooseFile();
      path = this.path.value.trim();
    }
    if (!path) {
      setText(this.note, T.needPath);
      this.path.focus();
      return null;
    }
    if (!/\.png$/i.test(path)) path = `${path}.png`;
    if (path !== this.agreed && !(await mayReplace(path))) { this.path.focus(); return null; }
    this.agreed = '';
    this.path.dataset.auto = '0';
    return path;
  }

  private async working<R>(job: () => Promise<R>): Promise<R | null> {
    this.busy = true;
    this.paint();
    try {
      return await awake(job);
    } catch (err) {
      noticeError(err);
      setText(this.note, err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      this.busy = false;
      this.paint();
    }
  }

  private async saveOne(): Promise<void> {
    const spec = this.spec(this.chosenStep());
    const path = spec && (await this.target());
    if (!spec || !path) return;
    const done = await this.working(async () => {
      setText(this.note, fill(T.drawing, { width: spec.width, height: spec.height }));
      await writePicture(await drawn(spec), path);
      return savedAt(path);
    });
    if (done === null) return;
    notice(fill(T.saved, { name: done }), 'ok');
    this.close();
  }

  private async copyOne(): Promise<void> {
    const spec = this.spec(this.chosenStep());
    if (!spec) return;
    const done = await this.working(async () => {
      setText(this.note, fill(T.drawing, { width: spec.width, height: spec.height }));
      const blob = await drawn(spec);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    });
    if (!done) return;
    notice(T.copied, 'ok');
    this.close();
  }

  private async saveEach(): Promise<void> {
    const first = this.spec(1);
    if (!first) return;
    let path = this.path.value.trim();
    const sheets = systemPlaces();
    if (canAsk()) {
      const asked = await askFolder(T.eachTitle, baseName(suggested() || T.step).replace(/\.png$/i, ''));
      if (asked.kind === 'cancelled') return;
      if (asked.kind === 'path') path = `${asked.path.replace(/[\\/]+$/, '')}/${baseName(path || suggested() || 'step.png')}`;
    }
    if (!path) { setText(this.note, T.needPath); this.path.focus(); return; }
    const cut = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
    const folder = path.slice(0, cut + 1);
    const stem = path.slice(cut + 1).replace(/\.png$/i, '') || 'step';
    const of = docStore.state.steps;
    const digits = Math.max(2, String(of).length);
    const files = Array.from({ length: of }, (_, i) => `${folder}${stem}-${String(i + 1).padStart(digits, '0')}.png`);
    if (!sheets && !(await mayReplace(...files))) return;
    const done = await this.working(async () => {
      for (const [i, file] of files.entries()) {
        setText(this.note, fill(T.drawingStep, { n: i + 1, of }));
        await writePicture(await drawn({ ...first, step: i + 1 }), file);
      }
      return sheets ? savedIn(folder.replace(/\/$/, '')) : folder || '/';
    });
    if (done === null) return;
    notice(fill(T.savedSteps, { count: of, folder: done }), 'ok');
    this.close();
  }
}

let dialog: PictureDialog | null = null;

function frameOver(host: HTMLElement): (aspect: number | null) => void {
  const frame = el('<div class="ui-pic-frame" hidden aria-hidden="true"></div>');
  host.append(frame);
  let shown: number | null = null;
  const place = (): void => {
    setHidden(frame, shown === null);
    if (shown === null) return;
    const w = host.clientWidth;
    const h = host.clientHeight;
    frame.style.setProperty('--pic-frame-w', `${Math.min(w, h * shown)}px`);
    frame.style.setProperty('--pic-frame-h', `${h}px`);
  };
  new ResizeObserver(() => { if (shown !== null) place(); }).observe(host);
  return (aspect) => {
    shown = aspect;
    place();
  };
}

let frame: (aspect: number | null) => void = () => undefined;

export function openPicture(): void {
  dialog ??= new PictureDialog();
  dialog.onFrame = frame;
  dialog.show();
}

const cmd: WindowCommand = { id: 'file.picture', title: T.cmd.title, summary: T.cmd.summary, icon: 'picture', group: S.group.file, keys: 'Mod+Shift+P', run: openPicture };
commands.add(cmd);

onShellMounted(({ hosts }) => { frame = frameOver(hosts.viewport); });
