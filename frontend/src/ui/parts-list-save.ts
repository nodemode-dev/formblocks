import { askSave, savedAt } from '../io/dialog';
import { freePath } from './confirm';
import { Dialog } from './dialogs';
import { docStore } from './doc-store';
import { el } from './dom';
import { notice, noticeError } from './notice';
import { runCommand } from './run';
import { S, fill } from './strings';

const T = S.partsList;
const FILTERS = [{ name: T.filterCsv, extensions: ['csv'] }, { name: T.filterTsv, extensions: ['tsv'] }];

class PathAsk extends Dialog {
  private readonly input = el<HTMLInputElement>(`<input class="ui-input ui-path-input" type="text" spellcheck="false" autocomplete="off" placeholder="${T.savePlaceholder}" aria-label="${T.saveTitle}">`);
  private settle: ((path: string | null) => void) | null = null;

  constructor() {
    super(T.saveTitle);
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    const ok = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.saveButton}</button>`);
    this.body.append(el(`<p class="ui-note">${T.saveNote}</p>`), this.input);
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

let asker: PathAsk | null = null;

function suggested(): string {
  const path = docStore.state.path;
  return path ? path.replace(/\.(fblk|ldr|mpd|dat|io|zip)$/i, '') + '-parts.csv' : '';
}

export async function saveList(params: Record<string, unknown>): Promise<void> {
  const asked = await askSave(T.saveTitle, FILTERS, suggested() || undefined);
  let path: string | null = null;
  if (asked.kind === 'path') path = asked.path;
  else if (asked.kind === 'unavailable') {
    const box = (asker ??= new PathAsk());
    path = await freePath((typed) => box.ask(typed), suggested(), /\.(csv|tsv|txt)$/i, '.csv');
  }
  if (!path) return;
  if (!/\.(csv|tsv|txt)$/i.test(path)) path = `${path}.csv`;
  if (!(await runCommand('parts.list_save', { ...params, path }))) return;
  const name = await savedAt(path).catch(noticeError);
  if (name !== undefined) notice(fill(T.saved, { name }), 'ok');
}
