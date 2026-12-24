import '../styles/render.css';
import { askSave, canAsk, savedAt, systemPlaces } from '../io/dialog';
import { settings } from '../io/settings';
import { viewExtras } from '../view/extras';
import { SAMPLES_MAX, TraceCancelled, type TraceProgress, type TraceSpec } from '../view/path-trace';
import { commands, keyLabel, type WindowCommand } from './commands';
import { Dialog } from './dialogs';
import { displayNow, setDisplay } from './display';
import { docStore } from './doc-store';
import { el, q, setDisabled, setHidden, setText } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { SIDE_MAX, SIDE_MIN, inShape, pictureEye, writePicture, type PictureSpec } from './picture-core';
import { R } from './render-strings';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { S, fill } from './strings';

type Background = TraceSpec['background'];

let strip: { root: HTMLElement; text: HTMLElement; fill: HTMLElement; stop: HTMLButtonElement } | null = null;
const jobs: AbortController[] = [];
let current: AbortController | null = null;

function shown(p: TraceProgress | null): void {
  if (!strip) return;
  setHidden(strip.root, !p);
  if (!p) return;
  const now = p.done < 1e-6 && p.of > 0 ? R.preparing : fill(R.progress, { done: Math.min(p.of, Math.floor(p.done) + 1), of: p.of });
  const waiting = jobs.length - 1;
  setText(strip.text, waiting > 0 ? `${now} · ${fill(R.waiting, { n: waiting })}` : now);
  strip.fill.style.transform = `scaleX(${Math.min(1, p.done / Math.max(1, p.of)).toFixed(4)})`;
}

export function rendering(): boolean {
  return jobs.length > 0;
}

export async function renderView(spec: TraceSpec): Promise<Blob> {
  const extras = viewExtras();
  if (!extras) throw new Error('The 3D view is not open in this window.');
  const job = new AbortController();
  jobs.push(job);
  if (jobs.length === 1) shown({ done: 0, of: spec.samples });
  try {
    return await extras.render(spec, (p) => { current = job; shown(p); }, job.signal);
  } finally {
    jobs.splice(jobs.indexOf(job), 1);
    if (current === job) current = null;
    if (!jobs.length) shown(null);
  }
}

export function renderForAgent(spec: PictureSpec, samples: number): Promise<Blob> {
  const view = spec.view ?? 'current';
  return renderView({ width: spec.width, height: spec.height, samples, background: spec.background, ground: spec.ground, view, pose: spec.pose ?? null });
}

function suggested(): string {
  const path = docStore.state.path;
  return path ? path.replace(/\.(fblk|ldr|mpd|dat)$/i, '') + '-render.png' : '';
}

class RenderDialog extends Dialog {
  private readonly width = el<HTMLInputElement>(`<input class="ui-input ui-pic-num" type="number" min="${SIDE_MIN}" max="${SIDE_MAX}" step="1" aria-label="${R.width}">`);
  private readonly height = el<HTMLInputElement>(`<input class="ui-input ui-pic-num" type="number" min="${SIDE_MIN}" max="${SIDE_MAX}" step="1" aria-label="${R.height}">`);
  private readonly samples = el<HTMLInputElement>(`<input class="ui-input ui-pic-num" type="number" min="1" max="${SAMPLES_MAX}" step="1" aria-label="${R.samples}">`);
  private readonly backgrounds = el(`<div class="ui-pic-row" role="radiogroup" aria-label="${R.background}"><span class="ui-pic-label">${R.background}</span><div class="ui-pic-choices">${(['scene', 'white', 'transparent'] as const).map((v) => `<label class="ui-pic-choice"><input type="radio" name="render-bg" value="${v}"><span>${R.backgrounds[v]}</span></label>`).join('')}</div></div>`);
  private readonly ground = el<HTMLInputElement>('<input type="checkbox">');
  private readonly path = el<HTMLInputElement>(`<input class="ui-input ui-path-input" type="text" spellcheck="false" autocomplete="off" placeholder="${R.placeholder}" aria-label="${R.file}">`);
  private readonly choose = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" title="${R.choose}" aria-label="${R.choose}">${icon('folder')}</button>`);
  private readonly note = el<HTMLParagraphElement>('<p class="ui-note ui-pic-note"></p>');
  private readonly go = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${R.render}</button>`);

  constructor() {
    super(R.title, 'render');
    const size = el(`<div class="ui-pic-row"><span class="ui-pic-label">${R.size}</span><div class="ui-pic-size"></div></div>`);
    q(size, '.ui-pic-size').append(this.width, el(`<span class="ui-pic-by">${R.by}</span>`), this.height);
    const count = el(`<div class="ui-pic-row"><span class="ui-pic-label">${R.samples}</span><div class="ui-render-samples"></div></div>`);
    q(count, '.ui-render-samples').append(this.samples, el(`<span class="ui-render-unit">${R.samplesNote}</span>`));
    const groundRow = el(`<label class="ui-pic-row ui-pic-check"><span class="ui-pic-label">${R.groundLabel}</span><span class="ui-pic-switch"></span></label>`);
    q(groundRow, '.ui-pic-switch').append(this.ground, el(`<span>${R.ground}</span>`));
    const file = el(`<div class="ui-pic-row"><span class="ui-pic-label">${R.file}</span><div class="ui-pic-file"></div></div>`);
    q(file, '.ui-pic-file').append(this.path, this.choose);
    setHidden(this.choose, !canAsk());
    setHidden(file, systemPlaces());
    this.body.append(size, count, this.backgrounds, groundRow, file, this.note);
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    this.foot.append(cancel, this.go);
    cancel.addEventListener('click', () => this.close());
    for (const input of [this.width, this.height, this.samples]) input.addEventListener('input', () => this.check());
    this.choose.addEventListener('click', () => { void this.chooseFile(); });
    this.go.addEventListener('click', () => { void this.start(); });
    this.path.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void this.start(); } });
  }

  show(): void {
    const d = displayNow();
    const size = inShape({ width: d.render_width, height: d.render_height });
    this.width.value = String(size.width);
    this.height.value = String(size.height);
    this.samples.value = String(d.render_samples);
    const bg = this.backgrounds.querySelector<HTMLInputElement>(`input[value="${this.background() || 'scene'}"]`);
    if (bg) bg.checked = true;
    if (!this.ground.dataset.set) { this.ground.checked = true; this.ground.dataset.set = '1'; }
    if (!systemPlaces() && (!this.path.value || this.path.dataset.auto === '1')) {
      this.path.value = suggested();
      this.path.dataset.auto = '1';
    }
    this.check();
    this.open(this.go);
  }

  private background(): Background | '' {
    return (this.backgrounds.querySelector<HTMLInputElement>('input:checked')?.value ?? '') as Background | '';
  }

  private values(): { width: number; height: number; samples: number } | null {
    const w = Number(this.width.value);
    const h = Number(this.height.value);
    const n = Number(this.samples.value);
    const side = (v: number): boolean => Number.isInteger(v) && v >= SIDE_MIN && v <= SIDE_MAX;
    if (!side(w) || !side(h)) return null;
    if (!Number.isInteger(n) || n < 1 || n > SAMPLES_MAX) return null;
    return { width: w, height: h, samples: n };
  }

  private check(): void {
    const v = this.values();
    const sides = [Number(this.width.value), Number(this.height.value)].every((n) => Number.isInteger(n) && n >= SIDE_MIN && n <= SIDE_MAX);
    setText(this.note, v ? '' : sides ? fill(R.badSamples, { max: SAMPLES_MAX }) : fill(R.badSize, { min: SIDE_MIN, max: SIDE_MAX }));
    setDisabled(this.go, !v);
  }

  private async chooseFile(): Promise<void> {
    const asked = await askSave(R.title, [{ name: 'PNG', extensions: ['png'] }], this.path.value || undefined);
    if (asked.kind === 'path') {
      this.path.value = asked.path;
      this.path.dataset.auto = '0';
    }
  }

  private async start(): Promise<void> {
    const v = this.values();
    if (!v) return;
    let path = this.path.value.trim();
    if (systemPlaces()) {
      const asked = await askSave(R.title, [{ name: 'PNG', extensions: ['png'] }], suggested() || undefined);
      if (asked.kind !== 'path') return;
      path = asked.path;
    } else if (!path && canAsk()) {
      await this.chooseFile();
      path = this.path.value.trim();
    }
    if (!path) {
      setText(this.note, R.needPath);
      this.path.focus();
      return;
    }
    if (!/\.png$/i.test(path)) path = `${path}.png`;
    this.path.dataset.auto = '0';
    const d = displayNow();
    const eye = pictureEye();
    if (eye?.ratio) {
      if (d.render_samples !== v.samples) setDisplay({ render_samples: v.samples });
    } else if (d.render_width !== v.width || d.render_height !== v.height || d.render_samples !== v.samples) setDisplay({ render_width: v.width, render_height: v.height, render_samples: v.samples });
    const spec: TraceSpec = { ...v, background: this.background() || 'scene', ground: this.ground.checked, view: 'current', pose: eye?.pose ?? null };
    this.close();
    try {
      const blob = await renderView(spec);
      await writePicture(blob, path);
      notice(fill(R.saved, { name: await savedAt(path) }), 'ok');
    } catch (err) {
      if (err instanceof TraceCancelled) notice(R.cancelled, 'info');
      else noticeError(err);
    }
  }
}

let dialog: RenderDialog | null = null;

export function openRender(): void {
  dialog ??= new RenderDialog();
  dialog.show();
}

const renderCmd: WindowCommand = { id: 'file.render', title: R.cmd.title, summary: R.cmd.summary, icon: 'render', group: S.group.file, run: openRender };
commands.add(renderCmd, {
  id: 'view.realistic',
  title: R.realistic.title,
  summary: R.realistic.summary,
  icon: 'render',
  group: S.group.view,
  checked: () => displayNow().realistic === true,
  run: () => { void runCommand('view.realistic_toggle').then(() => settings.refresh()); },
});

onShellMounted(({ hosts }) => {
  const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" data-cmd="file.render">${icon('render')}</button>`);
  b.title = renderCmd.keys ? `${renderCmd.title} · ${keyLabel(renderCmd.keys)}` : renderCmd.title;
  b.setAttribute('aria-label', renderCmd.title);
  hosts.fileTools.append(b);
  const root = el(`<div class="ui-render-strip" role="status" aria-live="polite" hidden><span class="ui-render-text"></span><span class="ui-render-bar"><span class="ui-render-fill"></span></span><button class="ui-btn ui-render-stop" type="button">${R.cancel}</button></div>`);
  const stop = q<HTMLButtonElement>(root, '.ui-render-stop');
  strip = { root, text: q(root, '.ui-render-text'), fill: q(root, '.ui-render-fill'), stop };
  stop.addEventListener('click', () => current?.abort());
  hosts.hud.append(root);
});
