import { ask as askBridge, bridge, mimeOf, onAndroid } from '../ui/android';

export interface FileFilter { name: string; extensions: string[] }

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

async function androidSave(filters: FileFilter[], defaultPath?: string): Promise<Asked> {
  const b = bridge();
  if (!b) return { kind: 'unavailable' };
  const given = (defaultPath ?? '').split(/[\\/]/).pop() ?? '';
  const ext = filters[0]?.extensions[0] ?? 'fblk';
  const name = given.includes('.') ? given : `${given || 'FormBlocks'}.${ext}`;
  const path = await askBridge((token) => b.pickSave(token, name, mimeOf(name)));
  return path ? { kind: 'path', path } : { kind: 'cancelled' };
}

export function askOpen(title: string, filters: FileFilter[], defaultPath?: string): Promise<Asked> {
  if (onAndroid()) return androidOpen();
  return ask('open', { title, filters, multiple: false, directory: false, ...(defaultPath ? { defaultPath } : {}) });
}

export function askFolder(title: string): Promise<Asked> {
  return ask('open', { title, multiple: false, directory: true });
}

export function askSave(title: string, filters: FileFilter[], defaultPath?: string): Promise<Asked> {
  if (onAndroid()) return androidSave(filters, defaultPath);
  return ask('save', { title, filters, ...(defaultPath ? { defaultPath } : {}) });
}

export async function setWindowTitle(title: string): Promise<void> {
  document.title = title;
  const invoke = await core();
  if (invoke) await invoke('set_window_title', { title }).catch(() => undefined);
}
