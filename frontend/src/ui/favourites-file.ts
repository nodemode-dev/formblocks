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

type Mode = 'export' | 'import';
type FileWords = Record<'filter' | 'exportTitle' | 'importTitle' | 'exportNote' | 'importNote' | 'exportPlaceholder' | 'importPlaceholder' | 'suggested', string>;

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

  ask(mode: Mode, words: FileWords, value = ''): Promise<string | null> {
    const title = mode === 'export' ? words.exportTitle : words.importTitle;
    this.setTitle(title);
    setText(this.note, mode === 'export' ? words.exportNote : words.importNote);
    setText(this.ok, mode === 'export' ? FS.exportButton : FS.importButton);
    setAttr(this.input, 'placeholder', mode === 'export' ? words.exportPlaceholder : words.importPlaceholder);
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

async function choose(mode: Mode, words: FileWords = FS): Promise<string | null> {
  const asked = mode === 'export' ? await askSave(words.exportTitle, [{ name: words.filter, extensions: ['json'] }], words.suggested) : await askOpen(words.importTitle, [{ name: words.filter, extensions: ['json'] }]);
  if (asked.kind === 'path') return asked.path;
  if (asked.kind === 'cancelled') return null;
  const box = (asker ??= new PathAsk());
  return mode === 'import' ? box.ask(mode, words) : freePath((typed) => box.ask(mode, words, typed), '', /\.json$/i, '.json');
}

export async function exportColours(): Promise<void> {
  let path = await choose('export', FS.colours);
  if (!path) return;
  if (!/\.json$/i.test(path)) path = `${path}.json`;
  const got = await runFor('colours.favourites_export', { path });
  if (!got) return;
  const name = await savedAt(path).catch(noticeError);
  if (name === undefined) return;
  notice(fill(FS.colours.exported, { n: (got.result as { colours: number }).colours, name }), 'ok');
}

export async function importColours(): Promise<void> {
  const path = await choose('import', FS.colours);
  if (!path) return;
  const got = await runFor('colours.favourites_import', { path });
  if (!got) return;
  const r = got.result as { added: number; already: number };
  notice(fill(FS.colours.imported, { added: r.added, already: r.already, name: baseName(path) }), 'ok');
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
  { id: 'favourites.exportColours', title: FS.colours.cmdExport.title, summary: FS.colours.cmdExport.summary, icon: 'save', group: S.group.file, run: () => { void exportColours(); } },
  { id: 'favourites.importColours', title: FS.colours.cmdImport.title, summary: FS.colours.cmdImport.summary, icon: 'open', group: S.group.file, run: () => { void importColours(); } },
);
