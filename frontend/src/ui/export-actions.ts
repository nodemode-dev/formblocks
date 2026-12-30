import { askSave, canAsk, savedAt } from '../io/dialog';
import { baseName } from '../io/recent';
import { settings } from '../io/settings';
import { commands, type WindowCommand } from './commands';
import { freePath } from './confirm';
import { Dialog } from './dialogs';
import { docStore } from './doc-store';
import { el, setHidden } from './dom';
import { XT } from './extra-strings';
import { notice, noticeError } from './notice';
import { panelRow, segmented, toggleField } from './panel-parts';
import { runFor } from './run';
import { S, fill } from './strings';
import '../styles/extra.css';

const T = S.exportModel;
const X = XT.export;
type Kind = 'glb' | 'obj' | 'stl';
type Size = 'scene' | 'real';
const FILTERS = { glb: { name: T.filterGlb, extensions: ['glb'] }, obj: { name: T.filterObj, extensions: ['obj'], folder: true }, stl: { name: T.filterStl, extensions: ['stl'] } };
const ENDING = /\.(glb|obj|stl)$/i;

class ExportAsk extends Dialog {
  private readonly input = el<HTMLInputElement>(`<input class="ui-input ui-path-input" type="text" spellcheck="false" autocomplete="off" placeholder="${T.placeholder}" aria-label="${T.title}">`);
  private readonly kinds = segmented<Kind>({ label: X.kind, value: 'glb', options: (['glb', 'obj', 'stl'] as const).map((k) => ({ value: k, label: X.kinds[k], title: X.kindNotes[k] })), onChange: () => { this.renamed(); this.paint(); } });
  private readonly sizes = segmented<Size>({ label: X.size, value: 'scene', options: [{ value: 'scene', label: X.scene }, { value: 'real', label: X.real }], onChange: (v) => { this.keptSize[this.kind === 'stl' ? 'stl' : 'mesh'] = v; this.paint(); } });
  private readonly quads = toggleField({ label: X.quads, value: true, onChange: () => undefined });
  private readonly kindRow = panelRow(X.kind, this.kinds, { note: X.kindNotes.glb });
  private readonly sizeRow = panelRow(X.size, this.sizes, { note: X.sizeNotes.scene });
  private readonly quadRow = panelRow(X.quads, this.quads, { note: X.quadsNote });
  private readonly pathRow = panelRow(X.path, this.input, { stack: true });
  private readonly ok = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.button}</button>`);
  private readonly keptSize: { mesh: Size; stl: Size } = { mesh: 'scene', stl: 'real' };
  private settle: ((path: string | null) => void) | null = null;

  constructor() {
    super(T.title, 'export');
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    this.body.append(el(`<p class="ui-note">${X.note}</p>`), this.kindRow.node, this.sizeRow.node, this.quadRow.node, this.pathRow.node);
    this.foot.append(cancel, this.ok);
    cancel.addEventListener('click', () => this.close());
    this.ok.addEventListener('click', () => this.finish());
    this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.finish(); } });
    this.input.addEventListener('input', () => {
      const typed = ENDING.exec(this.input.value)?.[1]?.toLowerCase() as Kind | undefined;
      if (typed && typed !== this.kind) { this.kinds.set(typed); this.paint(); }
    });
  }

  get kind(): Kind { return this.kinds.value(); }
  get size(): Size { return this.sizes.value(); }
  get joined(): boolean { return this.quads.value(); }

  start(): void {
    const s = settings.value;
    this.kinds.set((s['export_kind'] as Kind | undefined) ?? 'glb');
    this.keptSize.mesh = (s['export_size'] as Size | undefined) ?? 'scene';
    this.keptSize.stl = (s['export_stl_size'] as Size | undefined) ?? 'real';
    this.quads.set(s['export_quads'] !== false);
    this.paint();
  }

  keep(): void {
    void settings.set({ export_kind: this.kind, export_size: this.keptSize.mesh, export_stl_size: this.keptSize.stl, export_quads: this.joined });
  }

  private renamed(): void {
    if (ENDING.test(this.input.value)) this.input.value = this.input.value.replace(ENDING, `.${this.kind}`);
  }

  private paint(): void {
    const stl = this.kind === 'stl';
    this.sizes.set(this.keptSize[stl ? 'stl' : 'mesh']);
    this.kindRow.setNote(X.kindNotes[this.kind]);
    this.sizeRow.setNote(this.size === 'real' ? (stl ? X.sizeNotes.realMm : X.sizeNotes.realMetres) : stl ? X.sizeNotes.sceneStl : X.sizeNotes.scene);
    this.quads.setDisabled(this.kind !== 'obj');
  }

  /** typed: this box asks for the path too, where the system has no window of its own for that. */
  ask(value: string, typed = true): Promise<string | null> {
    this.settle?.(null);
    this.input.value = value.replace(ENDING, `.${this.kind}`);
    setHidden(this.pathRow.node, !typed);
    return new Promise((resolve) => {
      this.settle = resolve;
      this.open(typed ? this.input : this.ok);
      if (typed) this.input.select();
    });
  }

  private finish(): void {
    const path = this.pathRow.node.hidden ? `.${this.kind}` : this.input.value.trim();
    if (!path) { this.input.focus(); return; }
    const settle = this.settle;
    this.settle = null;
    super.close();
    settle?.(path);
  }

  override close(): void {
    const settle = this.settle;
    this.settle = null;
    super.close();
    settle?.(null);
  }
}

let asker: ExportAsk | null = null;

function suggested(): string {
  const path = docStore.state.path;
  return path ? path.replace(/\.(fblk|ldr|mpd|dat|io|zip)$/i, '') + '.glb' : '';
}

type Counts = { parts?: number; triangles?: number; missing?: string[]; written?: string; started?: { started: boolean; why?: string } | null };

function missingNote(r: Counts): string {
  const n = r.missing?.length ?? 0;
  return n ? fill(T.missing, { n: String(n) }) : '';
}

export async function exportModel(): Promise<void> {
  const box = (asker ??= new ExportAsk());
  box.start();
  let path: string | null = null;
  if (canAsk()) {
    if (!(await box.ask(suggested(), false))) return;
    const asked = await askSave(T.title, [FILTERS[box.kind]], suggested().replace(ENDING, `.${box.kind}`) || undefined);
    if (asked.kind === 'path') path = asked.path;
  } else path = await freePath((typed) => box.ask(typed), suggested(), ENDING, `.${box.kind}`);
  if (!path) return;
  if (!ENDING.test(path)) path = `${path}.${box.kind}`;
  box.keep();
  const answer = await runFor('model.export', { path, size: box.size, quads: box.joined });
  if (!answer) return;
  const r = answer.result as Counts;
  const name = await savedAt(path).catch(noticeError);
  if (name === undefined) return;
  notice(fill(T.done, { name, parts: String(r.parts ?? 0), triangles: String(r.triangles ?? 0) }) + missingNote(r), 'ok');
}

export async function sendToFormShot(): Promise<void> {
  const answer = await runFor('formshot.send', {});
  if (!answer) return;
  const r = answer.result as Counts;
  const name = baseName(r.written ?? (answer.result as { file?: string }).file ?? '');
  if (r.started && !r.started.started) notice(fill(T.sentNoApp, { why: r.started.why ?? '' }), 'info');
  else notice(fill(T.sent, { name }) + missingNote(r), 'ok');
}

async function toggleSync(): Promise<void> {
  const status = await runFor('formshot.status');
  if (!status) return;
  const want = !(status.result as { sync: { on: boolean } }).sync.on;
  const answer = await runFor('formshot.send', { open: want, sync: want });
  if (!answer) return;
  notice(want ? T.syncOn : T.syncOff, 'ok');
}

const F = S.group.file;
const cmd = (id: string, words: { title: string; summary: string }, ic: string, keys: string, run: () => void): WindowCommand =>
  ({ id, title: words.title, summary: words.summary, icon: ic, group: F, keys, run });

commands.add(
  cmd('file.export', T.cmd, 'exportModel', 'Mod+E', () => { void exportModel(); }),
  cmd('file.sendFormShot', T.send, 'sendShot', 'Mod+Shift+E', () => { void sendToFormShot(); }),
  cmd('file.formshotSync', T.sync, 'sendShot', '', () => { void toggleSync(); }),
);
