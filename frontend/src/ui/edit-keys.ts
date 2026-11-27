import { GRID_LDU, settings } from '../io/settings';
import { commands, type WindowCommand } from './commands';
import { docStore } from './doc-store';
import { viewport } from './model-view';
import { notice } from './notice';
import { angleStep, cancelDrag, cancelPick, cancelTurn, drop, holdCopies, holding, nextAngleStep, togglePivotTool, turnDrag, turnHeld, type Axis } from './placing';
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
  if (turnDrag(axis, turns)) return;
  if (holding()) { turnHeld(axis, turns); return; }
  if (!some()) return;
  void runCommand('part.rotate', { ids: selected(), axis, quarter_turns: turns });
}

function turnByStep(axis: Axis, sign: number): void {
  const turns = (sign * angleStep()) / 90;
  if (turnDrag(axis, turns)) return;
  if (holding()) { turnHeld(axis, turns); return; }
  if (!some()) return;
  void runCommand('part.rotate', { ids: selected(), axis, angle: sign * angleStep() });
}

interface Along { axis: Axis; sign: number }

function along(which: 'right' | 'forward', fallback: Axis): Along {
  const v = viewport()?.facing()[which];
  if (!v) return { axis: fallback, sign: 1 };
  const x = v[0] ?? 0;
  const z = -(v[2] ?? 0);
  const onX = fallback === 'x' ? Math.abs(x) >= Math.abs(z) : Math.abs(x) > Math.abs(z);
  return onX ? { axis: 'x', sign: x < 0 ? -1 : 1 } : { axis: 'z', sign: z < 0 ? -1 : 1 };
}

function tipOrRoll(which: 'right' | 'forward', fallback: Axis, sign: number, byStep: boolean): void {
  const a = along(which, fallback);
  if (byStep) turnByStep(a.axis, sign * a.sign);
  else turn(a.axis, sign * a.sign);
}

function nextAngle(): void {
  void runCommand('angle.step', { step: nextAngleStep() }).then(() => settings.refresh());
}

function duplicate(): void {
  const ids = selected();
  if (!ids.length || holdCopies()) return;
  void runCommand('part.duplicate', { ids, delta: [GRID_LDU[settings.value.grid_step].across, 0, 0] });
}

function escape(): void {
  if (cancelTurn() || cancelDrag()) return;
  if (holding()) { cancelPick(); return; }
  if (some()) { void runCommand('select.clear'); return; }
  if (docStore.state.editing.length > 1) { void runCommand('submodel.leave'); return; }
  togglePivotTool(false);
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
const TS = S.turn;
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
  c('edit.tip', E.tip, ed, 'rotate', 'T', () => tipOrRoll('right', 'x', 1, false)),
  c('edit.tipBack', E.tipBack, ed, 'rotate', 'Shift+T', () => tipOrRoll('right', 'x', -1, false)),
  c('edit.roll', E.roll, ed, 'rotate', 'Y', () => tipOrRoll('forward', 'z', 1, false)),
  c('edit.rollBack', E.rollBack, ed, 'rotate', 'Shift+Y', () => tipOrRoll('forward', 'z', -1, false)),
  c('edit.turnStep', TS.by, ed, 'rotate', 'Alt+R', () => turnByStep('y', 1)),
  c('edit.turnStepBack', TS.byBack, ed, 'rotate', 'Alt+Shift+R', () => turnByStep('y', -1)),
  c('edit.tipStep', TS.tip, ed, 'rotate', 'Alt+T', () => tipOrRoll('right', 'x', 1, true)),
  c('edit.tipStepBack', TS.tipBack, ed, 'rotate', 'Alt+Shift+T', () => tipOrRoll('right', 'x', -1, true)),
  c('edit.rollStep', TS.roll, ed, 'rotate', 'Alt+Y', () => tipOrRoll('forward', 'z', 1, true)),
  c('edit.rollStepBack', TS.rollBack, ed, 'rotate', 'Alt+Shift+Y', () => tipOrRoll('forward', 'z', -1, true)),
  c('angle.next', TS.next, S.group.view, 'rotate', 'A', nextAngle),
  c('edit.pivotTool', TS.pivot, ed, 'rotate', 'J', () => togglePivotTool()),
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
