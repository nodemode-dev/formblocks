import { askOpen, askSave, savedAt } from '../io/dialog';
import { baseName } from '../io/recent';
import { commands } from './commands';
import { freePath } from './confirm';
import { Dialog } from './dialogs';
import { el, setAttr, setText } from './dom';
import { FS } from './favourites-strings';
import { notice, noticeError } from './notice';
import { runFor } from './run';
import { S, fill, plural } from './strings';

const FILTERS = [{ name: FS.filter, extensions: ['json'] }];

type Mode = 'export' | 'import';

class PathAsk extends Dialog {
  private readonly input = el<HTMLInputElement>('<input class="ui-input ui-path-input" type="text" spellcheck="false" autocomplete="off">');
  private readonly note = el<HTMLParagraphElement>('<p class="ui-note"></p>');
  private readonly ok = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="button"></button>');
  private settle: ((path: string | null) => void) | null = null;

  constructor() {
    super(FS.exportTitle);
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    this.body.append(this.note, this.input);
    this.foot.append(cancel, this.ok);
    cancel.addEventListener('click', () => this.close());
    this.ok.addEventListener('click', () => this.finish());
    this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.finish(); } });
  }

  ask(mode: Mode, value = ''): Promise<string | null> {
    const title = mode === 'export' ? FS.exportTitle : FS.importTitle;
    this.setTitle(title);
    setText(this.note, mode === 'export' ? FS.exportNote : FS.importNote);
    setText(this.ok, mode === 'export' ? FS.exportButton : FS.importButton);
    setAttr(this.input, 'placeholder', mode === 'export' ? FS.exportPlaceholder : FS.importPlaceholder);
    setAttr(this.input, 'aria-label', title);
    this.input.value = value;
    this.settle?.(null);
    return new Promise((resolve) => {
      this.settle = resolve;
      this.open(this.input);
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

async function choose(mode: Mode): Promise<string | null> {
  const asked = mode === 'export' ? await askSave(FS.exportTitle, FILTERS, FS.suggested) : await askOpen(FS.importTitle, FILTERS);
  if (asked.kind === 'path') return asked.path;
  if (asked.kind === 'cancelled') return null;
  const box = (asker ??= new PathAsk());
  return mode === 'import' ? box.ask(mode) : freePath((typed) => box.ask(mode, typed), '', /\.json$/i, '.json');
}

interface Exported { parts: number; folders: number }
interface Imported { added: number; already: number; folders_added: number }

export async function exportFavourites(): Promise<void> {
  let path = await choose('export');
  if (!path) return;
  if (!/\.json$/i.test(path)) path = `${path}.json`;
  const got = await runFor('parts.favourites_export', { path });
  if (!got) return;
  const r = got.result as Exported;
  const name = await savedAt(path).catch(noticeError);
  if (name === undefined) return;
  notice(fill(FS.exported, { parts: plural(r.parts, FS.part, FS.parts), folders: plural(r.folders, FS.folder, FS.folders), name }), 'ok');
}

export async function importFavourites(): Promise<void> {
  const path = await choose('import');
  if (!path) return;
  const got = await runFor('parts.favourites_import', { path });
  if (!got) return;
  const r = got.result as Imported;
  const values = { added: plural(r.added, FS.part, FS.parts), already: plural(r.already, FS.part, FS.parts), folders: plural(r.folders_added, FS.newFolder, FS.newFolders), name: baseName(path) };
  notice(fill(r.folders_added ? FS.importedFolders : FS.imported, values), 'ok');
}

commands.add(
  { id: 'favourites.export', title: FS.cmdExport.title, summary: FS.cmdExport.summary, icon: 'save', group: S.group.file, run: () => { void exportFavourites(); } },
  { id: 'favourites.import', title: FS.cmdImport.title, summary: FS.cmdImport.summary, icon: 'open', group: S.group.file, run: () => { void importFavourites(); } },
);
