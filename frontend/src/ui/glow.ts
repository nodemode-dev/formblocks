import type { Placement } from '../io/api';
import { commands } from './commands';
import { docStore } from './doc-store';
import { notice } from './notice';
import { runCommand } from './run';
import { S } from './strings';
import { TL } from './tool-strings';

const T = TL.glow;
let last = 70;

export const glowOf = (list: Placement[]): number => Math.max(0, ...list.map((p) => p.glow ?? 0));

export async function setGlow(ids: string[], level: number): Promise<unknown> {
  if (level) last = level;
  return runCommand('part.glow', { ids, level });
}

export function toggleGlow(): void {
  const list = docStore.state.selection.map((id) => docStore.placements.get(id)).filter((p): p is Placement => !!p);
  if (!list.length) { notice(T.pick); return; }
  void setGlow(list.map((p) => p.id), list.every((p) => p.glow) ? 0 : last);
}

commands.add({ id: 'edit.glow', title: T.cmd.title, summary: T.cmd.summary, group: S.group.edit, icon: 'glow', run: toggleGlow });
