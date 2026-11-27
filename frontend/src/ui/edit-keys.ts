import { GRID_LDU, settings } from '../io/settings';
import { commands, type WindowCommand } from './commands';
import { docStore } from './doc-store';
import { notice } from './notice';
import { cancelPick, drop, holding, pick, turnHeld, type Axis } from './placing';
import { runCommand } from './run';
import { S } from './strings';

const selected = (): string[] => docStore.state.selection;
const some = (): boolean => selected().length > 0;

function nudge(dx: number, dy: number, dz: number, fine: boolean): void {
  if (!some()) return;
  const g = GRID_LDU[settings.value.grid_step];
  const across = fine ? 1 : g.across;
  const up = fine ? 1 : g.up;
  void runCommand('part.move', { ids: selected(), delta: [dx * across, dy * up, dz * across] });
}

function turn(axis: Axis, turns: number): void {
  if (holding()) { turnHeld(axis, turns); return; }
  if (!some()) return;
  void runCommand('part.rotate', { ids: selected(), axis, quarter_turns: turns });
}

function duplicate(): void {
  const ids = selected();
  if (!ids.length) return;
  const only = ids.length === 1 ? docStore.placements.get(ids[0] ?? '') : undefined;
  if (only) { pick(only.part, only.rotation, only.colour); return; }
  void runCommand('part.duplicate', { ids, delta: [GRID_LDU[settings.value.grid_step].across, 0, 0] });
}

function escape(): void {
  if (holding()) { cancelPick(); return; }
  if (some()) { void runCommand('select.clear'); return; }
  if (docStore.state.editing.length > 1) void runCommand('submodel.leave');
}

function enter(): void {
  const ids = selected();
  const one = ids.length === 1 ? docStore.placements.get(ids[0] ?? '') : undefined;
  if (one?.use) void runCommand('submodel.enter', { id: one.id });
  else if (ids.length) notice(S.edit.notAUse);
}

const c = (id: string, words: { title: string; summary: string }, group: string, icon: string, keys: string | undefined, run: () => void, also?: string[], enabled?: () => boolean): WindowCommand =>
  ({ id, title: words.title, summary: words.summary, group, icon, ...(keys ? { keys } : {}), ...(also ? { also } : {}), ...(enabled ? { enabled } : {}), run });

const E = S.edit;
const sel = S.group.select;
const ed = S.group.edit;

commands.add(
  c('select.all', E.all, sel, 'brick', 'Mod+A', () => { void runCommand('select.all'); }),
  c('select.invert', E.invert, sel, 'brick', 'Mod+I', () => { void runCommand('select.invert'); }),
  c('edit.escape', E.escape, sel, 'close', 'Escape', escape),
  c('edit.delete', E.del, ed, 'delete', 'Delete', () => { if (some()) void runCommand('part.delete', { ids: selected() }); }, ['Backspace'], some),
  c('edit.duplicate', E.duplicate, ed, 'duplicate', 'Mod+D', duplicate, undefined, some),
  c('place.drop', E.drop, ed, 'brick', 'Space', () => { void drop(); }, undefined, holding),
  c('edit.turn', E.turn, ed, 'rotate', 'R', () => turn('y', 1)),
  c('edit.turnBack', E.turnBack, ed, 'rotate', 'Shift+R', () => turn('y', -1)),
  c('edit.tip', E.tip, ed, 'rotate', 'T', () => turn('x', 1)),
  c('edit.tipBack', E.tipBack, ed, 'rotate', 'Shift+T', () => turn('x', -1)),
  c('edit.roll', E.roll, ed, 'rotate', 'Y', () => turn('z', 1)),
  c('edit.rollBack', E.rollBack, ed, 'rotate', 'Shift+Y', () => turn('z', -1)),
  c('edit.nudgeLeft', E.left, ed, 'prev', 'ArrowLeft', () => nudge(-1, 0, 0, false)),
  c('edit.nudgeRight', E.right, ed, 'next', 'ArrowRight', () => nudge(1, 0, 0, false)),
  c('edit.nudgeIn', E.in, ed, 'next', 'ArrowUp', () => nudge(0, 0, 1, false)),
  c('edit.nudgeOut', E.out, ed, 'prev', 'ArrowDown', () => nudge(0, 0, -1, false)),
  c('edit.nudgeUp', E.up, ed, 'next', 'Shift+ArrowUp', () => nudge(0, -1, 0, false)),
  c('edit.nudgeDown', E.down, ed, 'prev', 'Shift+ArrowDown', () => nudge(0, 1, 0, false)),
  c('edit.fineLeft', E.fineLeft, ed, 'prev', 'Alt+ArrowLeft', () => nudge(-1, 0, 0, true)),
  c('edit.fineRight', E.fineRight, ed, 'next', 'Alt+ArrowRight', () => nudge(1, 0, 0, true)),
  c('edit.fineIn', E.fineIn, ed, 'next', 'Alt+ArrowUp', () => nudge(0, 0, 1, true)),
  c('edit.fineOut', E.fineOut, ed, 'prev', 'Alt+ArrowDown', () => nudge(0, 0, -1, true)),
  c('edit.fineUp', E.fineUp, ed, 'next', 'Alt+Shift+ArrowUp', () => nudge(0, -1, 0, true)),
  c('edit.fineDown', E.fineDown, ed, 'prev', 'Alt+Shift+ArrowDown', () => nudge(0, 1, 0, true)),
  c('edit.hide', E.hide, ed, 'eyeOff', 'H', () => { if (some()) void runCommand('part.hide', { ids: selected() }); }),
  c('edit.showAll', E.showAll, ed, 'eye', 'Shift+H', () => { void runCommand('part.show'); }),
  c('edit.hideOthers', E.hideOthers, ed, 'eyeOff', 'Alt+H', () => { if (some()) void runCommand('part.hide_others', { ids: selected() }); }),
  c('submodel.enterSelected', E.enter, S.group.model, 'submodel', 'Enter', enter),
);
