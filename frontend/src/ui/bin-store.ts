import { api } from '../io/api';
import { docStore } from './doc-store';

let names: string[] = [];
let asked = -1;
const watchers = new Set<() => void>();

async function refresh(): Promise<void> {
  const revision = docStore.state.revision;
  if (revision === asked) return;
  asked = revision;
  try {
    const answer = await api.run('bin.list');
    const next = (answer.result as { names?: string[] } | null)?.names ?? [];
    if (next.join('\n') === names.join('\n')) return;
    names = next;
    for (const fn of watchers) fn();
  } catch {
    return;
  }
}

docStore.onChange(() => { void refresh(); });

export const buildBin = {
  names: (): string[] => names,
  onChange(fn: () => void): void {
    watchers.add(fn);
    void refresh();
  },
};
