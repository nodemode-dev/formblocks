import { askSave, savedAt } from '../io/dialog';
import { baseName } from '../io/recent';
import { commands, keyLabel, type WindowCommand } from './commands';
import { Dialog } from './dialogs';
import { docStore } from './doc-store';
import { el } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { runFor } from './run';
import { onShellMounted } from './shell';
import { S, fill } from './strings';

const T = S.exportModel;
const FILTERS = [{ name: T.filterGlb, extensions: ['glb'] }, { name: T.filterObj, extensions: ['obj'], folder: true }, { name: T.filterStl, extensions: ['stl'] }];

class ExportAsk extends Dialog {
  private readonly input = el<HTMLInputElement>(`<input class="ui-input ui-path-input" type="text" spellcheck="false" autocomplete="off" placeholder="${T.placeholder}" aria-label="${T.title}">`);
  private settle: ((path: string | null) => void) | null = null;

  constructor() {
    super(T.title);
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    const ok = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.button}</button>`);
    this.body.append(el(`<p class="ui-note">${T.note}</p>`), this.input);
    this.foot.append(cancel, ok);
    cancel.addEventListener('click', () => this.close());
    ok.addEventListener('click', () => this.finish());
    this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.finish(); } });
  }

  ask(value: string): Promise<string | null> {
    this.settle?.(null);
    this.input.value = value;
    return new Promise((resolve) => {
      this.settle = resolve;
      this.open(this.input);
      this.input.select();
    });
  }

  private finish(): void {
    const path = this.input.value.trim();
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
let syncing = false;

function suggested(): string {
  const path = docStore.state.path;
  return path ? path.replace(/\.(fblk|ldr|mpd|dat)$/i, '') + '.glb' : '';
}

type Counts = { parts?: number; triangles?: number; missing?: string[]; written?: string; started?: { started: boolean; why?: string } | null };

function missingNote(r: Counts): string {
  const n = r.missing?.length ?? 0;
  return n ? fill(T.missing, { n: String(n) }) : '';
}

export async function exportModel(): Promise<void> {
  const asked = await askSave(T.title, FILTERS, suggested() || undefined);
  let path: string | null = null;
  if (asked.kind === 'path') path = asked.path;
  else if (asked.kind === 'unavailable') {
    asker ??= new ExportAsk();
    path = await asker.ask(suggested());
  }
  if (!path) return;
  if (!/\.(glb|obj|stl)$/i.test(path)) path = `${path}.glb`;
  const answer = await runFor('model.export', { path });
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
  const want = !syncing;
  const answer = await runFor('formshot.send', { open: want, sync: want });
  if (!answer) return;
  syncing = want;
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

function button(id: string): HTMLButtonElement {
  const c = commands.get(id);
  const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" data-cmd="${id}">${icon(c?.icon ?? 'info')}</button>`);
  b.title = c ? `${c.title} · ${keyLabel(c.keys)}` : id;
  b.setAttribute('aria-label', c?.title ?? id);
  return b;
}

onShellMounted(({ hosts }) => {
  hosts.fileTools.append(button('file.export'), button('file.sendFormShot'));
});
