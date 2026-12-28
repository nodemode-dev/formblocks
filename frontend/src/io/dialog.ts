import { ask as askBridge, bridge, mimeOf, mobile, platformName, savesFolder, type MobileBridge, type Sent } from '../ui/android';
import { MB } from '../ui/mobile-strings';
import { notice } from '../ui/notice';
import { askWhere, keepSavePlace, type SavePlace } from '../ui/save-ask';
import { fill } from '../ui/strings';
import { api } from './api';
import { baseName } from './recent';

/** folder: the engine writes another file beside this kind, so a phone or tablet needs a folder for the pair. */
export interface FileFilter { name: string; extensions: string[]; folder?: boolean }

export const inDesktop = (): boolean => '__TAURI_INTERNALS__' in window;

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

let invoker: Promise<Invoke | null> | null = null;

function core(): Promise<Invoke | null> {
  invoker ??= inDesktop() ? import('@tauri-apps/api/core').then((m) => m.invoke as Invoke, () => null) : Promise.resolve(null);
  return invoker;
}

export async function desktopCall<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  const invoke = await core();
  if (!invoke) return null;
  try {
    return (await invoke(cmd, args)) as T;
  } catch {
    return null;
  }
}

export type Asked ={ kind: 'path'; path: string } | { kind: 'cancelled' } | { kind: 'unavailable' };

async function ask(cmd: 'open' | 'save', options: Record<string, unknown>): Promise<Asked> {
  const invoke = await core();
  if (!invoke) return { kind: 'unavailable' };
  try {
    const answer = await invoke(`plugin:dialog|${cmd}`, { options });
    if (typeof answer === 'string' && answer) return { kind: 'path', path: answer };
    if (answer && typeof answer === 'object' && 'path' in answer && typeof (answer as { path: unknown }).path === 'string') return { kind: 'path', path: (answer as { path: string }).path };
    return { kind: 'cancelled' };
  } catch {
    return { kind: 'unavailable' };
  }
}

async function androidOpen(): Promise<Asked> {
  const b = bridge();
  if (!b) return { kind: 'unavailable' };
  const path = await askBridge((token) => b.pickOpen(token));
  return path ? { kind: 'path', path } : { kind: 'cancelled' };
}

interface Placed { path: string; name: string; folder: string; shown: string }
const placed = new Map<string, Placed>();
const paired = new Map<string, string>();

async function inSavesFolder(name: string, folder: boolean): Promise<Asked | null> {
  const b = bridge();
  if (!b) return null;
  const held = (await askBridge((token) => b.filesAccess(token), 20000)) === 'yes' || (await askBridge((token) => b.filesAllow(token))) === 'yes';
  if (held) {
    try {
      const at = await api.exportPlace(name, folder);
      placed.set(at.path, at);
      return { kind: 'path', path: at.path };
    } catch {
      void 0;
    }
  }
  keepSavePlace('sheet');
  notice(fill(MB.noAccess, { folder: savesFolder() }), 'info');
  return null;
}

async function mobileSave(filters: FileFilter[], defaultPath: string | undefined, model: boolean): Promise<Asked> {
  const b = bridge();
  if (!b) return { kind: 'unavailable' };
  const given = baseName(defaultPath ?? '');
  const first = filters[0]?.extensions[0] ?? 'fblk';
  let name = given.includes('.') ? given : `${given || 'FormBlocks'}.${first}`;
  if (!model) {
    const choice = await askWhere(filters);
    if (!choice) return { kind: 'cancelled' };
    if (choice.ext && filters.length > 1) name = `${name.replace(/\.[^.]+$/, '')}.${choice.ext}`;
    if (filters.find((f) => f.extensions.includes(choice.ext))?.folder) {
      const at = await folderFor(b, name.replace(/\.[^.]+$/, ''), choice.place);
      if (at.kind !== 'path') return at;
      paired.set(`${at.path}/${name}`, at.path);
      return { kind: 'path', path: `${at.path}/${name}` };
    }
    const there = choice.place === 'folder' ? await inSavesFolder(name, false) : null;
    if (there) return there;
  }
  const path = await askBridge((token) => b.pickSave(token, name, mimeOf(name)));
  return path ? { kind: 'path', path } : { kind: 'cancelled' };
}

async function folderFor(b: MobileBridge, name: string, place: SavePlace): Promise<Asked> {
  const there = place === 'folder' ? await inSavesFolder(name, true) : null;
  if (there) return there;
  const path = await askBridge((token) => b.pickFolder(token, name));
  return path ? { kind: 'path', path } : { kind: 'cancelled' };
}

async function mobileFolder(name: string): Promise<Asked> {
  const b = bridge();
  if (!b) return { kind: 'unavailable' };
  const choice = await askWhere([]);
  return choice ? folderFor(b, name, choice.place) : { kind: 'cancelled' };
}

/** Whether the system can be asked for a file or folder: on a computer in the app, and on a phone or tablet. */
export const canAsk = (): boolean => inDesktop() || bridge() !== null;

/** On a phone or tablet the system's own window chooses the place, so no path is shown or typed. */
export const systemPlaces = (): boolean => bridge() !== null;

function sent(text: string): Sent | null {
  try {
    return JSON.parse(text) as Sent;
  } catch {
    return null;
  }
}

/** Called once the engine has written a file at a path askSave answered. Answers where the person finds it, in words,
 * and throws with a plain reason when it did not get there. */
export async function savedAt(path: string): Promise<string> {
  const b = bridge();
  if (!b) return baseName(path);
  const pair = paired.get(path);
  if (pair) return fill(MB.at, { name: baseName(path), folder: await savedIn(pair) });
  const own = placed.get(path);
  if (own) return fill(MB.at, { name: own.name, folder: own.folder });
  const got = sent(await askBridge((token) => b.fileDone(token, path)));
  if (got?.kept) return '';
  if (!got?.files) throw new Error(fill(MB.failed, { system: platformName(), name: got?.name || baseName(path) }));
  const name = got.name || baseName(path);
  return got.folder ? fill(MB.at, { name, folder: got.folder }) : name;
}

/** The same for a folder askFolder answered: everything the engine wrote in it is there now. */
export async function savedIn(folder: string): Promise<string> {
  const b = bridge();
  if (!b) return folder;
  const own = placed.get(folder);
  if (own) return own.shown;
  const got = sent(await askBridge((token) => b.folderDone(token, folder), 3600000));
  const name = got?.folder || got?.name || baseName(folder);
  if (!got?.files) throw new Error(fill(MB.failed, { system: platformName(), name: baseName(folder) }));
  if (got.of && got.files < got.of) throw new Error(fill(MB.partly, { n: got.files, of: got.of, name }));
  return name;
}

export function askOpen(title: string, filters: FileFilter[], defaultPath?: string): Promise<Asked> {
  if (mobile()) return androidOpen();
  return ask('open', { title, filters, multiple: false, directory: false, ...(defaultPath ? { defaultPath } : {}) });
}

/** name is the folder made for the files on a phone or tablet; a computer answers the folder chosen itself. */
export function askFolder(title: string, name = 'FormBlocks'): Promise<Asked> {
  if (mobile()) return mobileFolder(name);
  return ask('open', { title, multiple: false, directory: true });
}

/** model: true for a model the person keeps working on, which always gets a place of its own. */
export function askSave(title: string, filters: FileFilter[], defaultPath?: string, model = false): Promise<Asked> {
  if (mobile()) return mobileSave(filters, defaultPath, model);
  return computerSave(title, filters, defaultPath);
}

/** A name typed without its ending gets one here. The system's window only looked for the name as typed, so it is shown
 * again when the full name is taken, to ask before that file is replaced. */
async function computerSave(title: string, filters: FileFilter[], defaultPath: string | undefined): Promise<Asked> {
  const asked = await ask('save', { title, filters, ...(defaultPath ? { defaultPath } : {}) });
  if (asked.kind !== 'path') return asked;
  const typed = asked.path.toLowerCase();
  if (filters.some((f) => f.extensions.some((e) => typed.endsWith(`.${e}`)))) return asked;
  const full = `${asked.path}.${filters[0]?.extensions[0] ?? 'fblk'}`;
  const taken = await api.filesThere([full]).then((a) => a.there.length > 0, () => true);
  return taken ? computerSave(title, filters, full) : { kind: 'path', path: full };
}

export async function setWindowTitle(title: string): Promise<void> {
  document.title = title;
  const invoke = await core();
  if (invoke) await invoke('set_window_title', { title }).catch(() => undefined);
}
