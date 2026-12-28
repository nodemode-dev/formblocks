import { commands } from './commands';
import { docStore } from './doc-store';
import { notice } from './notice';
import { runCommand } from './run';
import { S } from './strings';
import { TL } from './tool-strings';

const T = TL.freeze;

export const isFrozen = (id: string): boolean => docStore.placements.get(id)?.frozen === true;

export function frozenItems(): number {
  let n = 0;
  for (const sub of docStore.allSubmodels()) for (const p of docStore.placementsOf(sub)) if (p.frozen) n++;
  return n;
}

export function freeze(ids: string[]): void {
  if (ids.length) void runCommand('part.freeze', { ids });
  else notice(T.pick);
}

export function unfreeze(ids?: string[]): void {
  if (ids) void runCommand('part.unfreeze', { ids });
  else if (frozenItems()) void runCommand('part.unfreeze');
  else notice(T.none);
}

commands.add(
  { id: 'edit.freeze', title: T.cmd.title, summary: T.cmd.summary, group: S.group.edit, icon: 'freeze', keys: 'U', run: () => freeze(docStore.state.selection.slice()) },
  { id: 'edit.unfreezeAll', title: T.all.title, summary: T.all.summary, group: S.group.edit, icon: 'unfreeze', keys: 'Shift+U', run: () => unfreeze() },
);
