import { askOpen, askSave, canAsk, savedAt } from '../../io/dialog';
import type { AnimationPreset } from '../../view/anim-types';
import { AN } from '../anim-strings';
import { Dialog } from '../dialogs';
import { el, q, setDisabled, setHidden, setText } from '../dom';
import { notice, noticeError } from '../notice';
import { runFor } from '../run';
import { S, fill } from '../strings';
import { flush, studio } from './studio';

const T = AN.preset;
const FILTERS = [{ name: T.file, extensions: ['json'] }];

export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function exportPreset(p: AnimationPreset): Promise<void> {
  try {
    if (!canAsk()) {
      const got = (await runFor('anim.preset_export', { preset: p.id }))?.result as { file_name: string; text: string } | undefined;
      if (!got) return;
      download(new Blob([got.text], { type: 'application/json' }), got.file_name);
      notice(fill(T.exported, { name: got.file_name }), 'ok');
      return;
    }
    const asked = await askSave(p.name, FILTERS, `${p.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'preset'}.json`);
    if (asked.kind !== 'path') return;
    const path = /\.json$/i.test(asked.path) ? asked.path : `${asked.path}.json`;
    if (await runFor('anim.preset_export', { preset: p.id, path })) notice(fill(T.exported, { name: await savedAt(path) }), 'ok');
  } catch (err) { noticeError(err); }
}

function pickFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const field = el<HTMLInputElement>('<input type="file" accept=".json,application/json">');
    field.addEventListener('change', () => { const f = field.files?.[0]; if (f) f.text().then(resolve, () => resolve(null)); else resolve(null); });
    field.addEventListener('cancel', () => resolve(null));
    field.click();
  });
}

export async function importPreset(): Promise<void> {
  try {
    let params: Record<string, string>;
    if (canAsk()) {
      const asked = await askOpen(AN.library.importPreset, FILTERS);
      if (asked.kind !== 'path') return;
      params = { path: asked.path };
    } else {
      const text = await pickFile();
      if (!text) return;
      params = { text };
    }
    const got = await runFor('anim.preset_import', params);
    if (got) notice(fill(T.imported, { name: (got.result as { imported: string }).imported }), 'ok');
  } catch (err) { noticeError(err); }
}

class PresetDialog extends Dialog {
  private readonly name: HTMLInputElement;
  private readonly about: HTMLTextAreaElement;
  private readonly note: HTMLElement;
  private readonly ok: HTMLButtonElement;

  constructor() {
    super(T.title);
    const form = el(`<div class="an-form"><label><span>${T.name}</span><input class="ui-input" type="text" maxlength="80" autocomplete="off"></label><label><span>${T.about}</span><textarea class="ui-input" rows="2" maxlength="400"></textarea></label><p class="ui-note">${AN.whole.presetNote}</p></div>`);
    this.name = q<HTMLInputElement>(form, 'input');
    this.about = q<HTMLTextAreaElement>(form, 'textarea');
    this.note = q(form, '.ui-note');
    this.ok = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${AN.video.go}</button>`);
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    cancel.addEventListener('click', () => this.close());
    this.ok.addEventListener('click', () => { void this.save(); });
    this.name.addEventListener('input', () => this.paint());
    this.name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void this.save(); } });
    this.body.append(form);
    this.foot.append(cancel, this.ok);
  }

  private held(): AnimationPreset | undefined {
    const name = this.name.value.trim().toLowerCase();
    return studio.presets.find((p) => !p.builtIn && p.name.toLowerCase() === name);
  }

  private paint(): void {
    const held = this.held();
    setText(this.note, held ? fill(T.replace, { name: held.name }) : AN.whole.presetNote);
    setDisabled(this.ok, !this.name.value.trim());
    setHidden(this.note, false);
  }

  ask(): void {
    const own = studio.anim?.name ?? '';
    this.name.value = studio.presets.some((p) => p.builtIn && p.name.toLowerCase() === own.toLowerCase()) ? fill(AN.timeline.copyName, { name: own }) : own;
    this.about.value = this.held()?.description ?? '';
    this.paint();
    this.open(this.name);
    this.name.select();
  }

  private async save(): Promise<void> {
    const name = this.name.value.trim();
    if (!name) return;
    await flush();
    const got = studio.anim?.id ? await runFor('anim.preset_save', { animation: studio.anim.id, name, description: this.about.value.trim(), ...(this.held() ? { replace: true } : {}) }) : null;
    if (!got) return;
    this.close();
    notice(fill(T.saved, { name }), 'ok');
  }
}
let dialog: PresetDialog | null = null;
export function savePreset(): void {
  dialog ??= new PresetDialog();
  dialog.ask();
}
