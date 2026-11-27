import { api } from './api';

export interface Recent { path: string; exists: boolean }

export function readRecent(raw: unknown): Recent[] {
  const files = (raw as { files?: unknown } | null)?.files;
  if (!Array.isArray(files)) return [];
  return files.flatMap((f): Recent[] => {
    if (typeof f === 'string') return [{ path: f, exists: true }];
    const o = f as { path?: unknown; exists?: unknown } | null;
    return typeof o?.path === 'string' ? [{ path: o.path, exists: o.exists !== false }] : [];
  });
}

export async function recentFiles(): Promise<Recent[]> {
  try {
    return readRecent((await api.run('model.recent')).result);
  } catch {
    return [];
  }
}

export const baseName = (path: string): string => path.split(/[\\/]/).pop() ?? path;
