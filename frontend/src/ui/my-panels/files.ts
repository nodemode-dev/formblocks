import { askOpen, askSave, savedAt } from '../../io/dialog';
import { settings } from '../../io/settings';
import { commands } from '../commands';
import { freePath } from '../confirm';
import { FS } from '../favourites-strings';
import { notice, noticeError } from '../notice';
import { runFor } from '../run';
import { S, fill, plural } from '../strings';
import { askText } from './ask';
import { plain } from './entries';
import { savedSpaces } from './spaces';
import { flushMine, mine } from './store';
import { MP } from './strings';

const T = MP.spaces;
const FILTERS = [{ name: T.filter, extensions: ['json'] }];

const fileName = (name: string): string => `${name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'workspace'}.json`;

export async function exportSpaces(name?: string): Promise<void> {
  const title = plain(T.export.title);
  const asked = await askSave(title, FILTERS, name ? fileName(name) : T.file);
  const box = (value: string): Promise<string | null> => askText({ title, label: FS.exportPlaceholder.replace('favourites', 'workspaces'), button: FS.exportButton, note: T.exportNote, value });
  let path = asked.kind === 'path' ? asked.path : asked.kind === 'cancelled' ? null : await freePath(box, '', /\.json$/i, '.json');
  if (!path) return;
  if (!/\.json$/i.test(path)) path = `${path}.json`;
  await flushMine();
  const got = await runFor('workspace.export', { path, ...(name ? { name } : {}) });
  if (!got) return;
  const at = await savedAt(path).catch(noticeError);
  if (at !== undefined) notice(fill(T.exported, { name: at }), 'ok');
}

interface Brought { workspaces: number; panels: number; already: number; skipped: number }

export async function importSpaces(): Promise<void> {
  const title = plain(T.import.title);
  const asked = await askOpen(title, FILTERS);
  const path = asked.kind === 'path' ? asked.path : asked.kind === 'cancelled' ? null : await askText({ title, label: FS.importPlaceholder.replace('favourites', 'workspaces'), button: FS.importButton, note: T.importNote });
  if (!path) return;
  await flushMine();
  const got = await runFor('workspace.import', { path });
  if (!got) return;
  await settings.refresh();
  const r = got.result as Brought;
  const workspaces = plural(r.workspaces, T.count.workspace, T.count.workspaces);
  const panels = plural(r.panels, T.count.panel, T.count.panels);
  const words = r.workspaces && r.panels ? fill(T.importedBoth, { workspaces, panels }) : r.workspaces || r.panels ? fill(T.imported, { what: r.workspaces ? workspaces : panels }) : T.already;
  notice(r.skipped ? `${words} ${fill(T.skipped, { n: r.skipped })}` : words, 'ok');
}

commands.add(
  { id: 'workspaces.export', title: T.export.title, summary: T.export.summary, icon: 'share', group: S.group.window, enabled: () => savedSpaces().length + mine('my_panels').length > 0, run: () => { void exportSpaces(); } },
  { id: 'workspaces.import', title: T.import.title, summary: T.import.summary, icon: 'open', group: S.group.window, run: () => { void importSpaces(); } },
);
