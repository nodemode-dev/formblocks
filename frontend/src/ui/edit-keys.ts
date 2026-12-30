import { api } from '../io/api';
import { GRID_LDU, liftLdu, settings } from '../io/settings';
import { setClickPort, setEmptyDoubleClick, setPaintPort } from '../view/click-hub';
import { viewExtras } from '../view/extras';
import { handlesOn, setHandles } from '../view/move-hub';
import { commands, keyLabel, type KeyMap, type WindowCommand } from './commands';
import { anyDialogOpen } from './dialogs';
import { currentColour } from './current-colour';
import { docStore } from './doc-store';
import { viewport } from './model-view';
import { notice, noticeError, noticeOver } from './notice';
import { aimPivot, angleStep, cancelDrag, cancelPick, cancelTurn, dragging, drop, holdCopies, holdPaste, holding, pivotAiming, togglePivotTool, turnDrag, turnHeld, type Axis } from './placing';
import { XT } from './extra-strings';
import { stepBackJoin, toggleConnectorRings, toggleHingeTool, toggleJoinTool } from './join-tool';
import { runCommand } from './run';
import { S, fill } from './strings';

const selected = (): string[] => docStore.state.selection;
const some = (): boolean => selected().length > 0;

/** A part in the hand has no place to be nudged from, so the arrow keys turn it: across it turns, in and out it tips, up and down it rolls. */
function turnInHand(dx: number, dy: number, dz: number, fine: boolean): boolean {
  if (!holding() && !dragging()) return false;
  if (dx) (fine ? turnByStep : turn)('y', dx);
  else if (dz) tipOrRoll('right', -dz, fine);
  else tipOrRoll('forward', dy, fine);
  return true;
}

function nudge(dx: number, dy: number, dz: number, fine: boolean): void {
  if (turnInHand(dx, dy, dz, fine) || !some()) return;
  const across = fine ? 1 : GRID_LDU[settings.value.grid_step].across;
  const up = fine ? 1 : liftLdu();
  const delta = [0, dy * up, 0];
  for (const [amount, a] of [[dx, along('right')], [dz, along('forward')]] as const) {
    if (amount) delta[a.axis === 'x' ? 0 : 2] = amount * a.sign * across;
  }
  void runCommand('part.move', { ids: selected(), delta });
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

const sideOf = (v: number[], axis: Axis): number => ((axis === 'x' ? v[0] ?? 0 : -(v[2] ?? 0)) < 0 ? -1 : 1);

function along(which: 'right' | 'forward'): Along {
  const f = viewport()?.facing();
  if (!f) return { axis: which === 'right' ? 'x' : 'z', sign: 1 };
  const r = f.right;
  const across: Axis = Math.abs(r[0] ?? 0) >= Math.abs(r[2] ?? 0) ? 'x' : 'z';
  if (which === 'right') return { axis: across, sign: sideOf(r, across) };
  const deep: Axis = across === 'x' ? 'z' : 'x';
  return { axis: deep, sign: sideOf(f.into, deep) };
}

function tipOrRoll(which: 'right' | 'forward', sign: number, byStep: boolean): void {
  const a = along(which);
  if (byStep) turnByStep(a.axis, sign * a.sign);
  else turn(a.axis, sign * a.sign);
}

function tipByStep(sign: number): void {
  const a = along('right');
  turnByStep(a.axis, sign * a.sign);
}

const ARROWS = ['Left', 'Right', 'Up', 'Down'] as const;

export const arrowTurnKeys = (): KeyMap => {
  const map: KeyMap = {};
  for (const a of ARROWS) {
    map[`edit.turn${a}`] = [`Arrow${a}`];
    map[`edit.turnHalf${a}`] = [`Shift+Arrow${a}`];
  }
  Object.assign(map, {
    'edit.nudgeLeft': ['Mod+ArrowLeft'], 'edit.nudgeRight': ['Mod+ArrowRight'], 'edit.nudgeIn': ['Mod+ArrowUp'], 'edit.nudgeOut': ['Mod+ArrowDown'],
    'edit.nudgeUp': ['Mod+Shift+ArrowUp'], 'edit.nudgeDown': ['Mod+Shift+ArrowDown'],
  });
  return map;
};

function nextAngle(): void {
  void runCommand('angle.next').then(() => settings.refresh());
}

function prevAngle(): void {
  void runCommand('angle.prev').then(() => settings.refresh());
}

export const arrowsTurn = (): boolean => {
  const now = commands.changedKeys();
  return Object.entries(arrowTurnKeys()).every(([id, chords]) => JSON.stringify(now[id]) === JSON.stringify(chords));
};

function toggleArrowTurns(): void {
  const preset = arrowTurnKeys();
  const on = !arrowsTurn();
  const next = { ...commands.changedKeys() };
  for (const id of Object.keys(preset)) {
    if (on) next[id] = preset[id] as string[];
    else delete next[id];
  }
  const mod = keyLabel('Mod');
  void settings.set({ keys: next }).then((ok) => { if (ok) notice(fill(on ? S.prefs.arrows.on : S.prefs.arrows.off, { mod })); });
}

function duplicate(): void {
  const ids = selected();
  if (!ids.length || holdCopies()) return;
  void runCommand('part.duplicate', { ids, delta: [GRID_LDU[settings.value.grid_step].across, 0, 0] });
}

function duplicateInPlace(): void {
  const ids = selected();
  if (!ids.length) return;
  void runCommand('part.duplicate', { ids });
}

let copiedHere = '';

const typingIn = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

async function copyOut(cut: boolean): Promise<void> {
  const ids = selected();
  if (!ids.length) return;
  try {
    const answer = await api.run(cut ? 'clipboard.cut' : 'clipboard.copy', { ids });
    const got = answer.result as { text: string; count: number };
    copiedHere = got.text;
    const count = fill(got.count === 1 ? S.place.one : S.place.many, { n: got.count });
    try {
      await navigator.clipboard.writeText(got.text);
      notice(fill(E.copied, { count }));
    } catch {
      notice(fill(E.copiedHere, { count }));
    }
  } catch (err) {
    noticeError(err);
  }
}

const partLines = (text: string): number => text.split(/\r?\n/).filter((l) => /^\s*1\s/.test(l)).length;

function pasteText(text: string): void {
  const n = partLines(text);
  if (!n) { notice(E.nothingToPaste); return; }
  holdPaste(text, n);
}

async function pasteFromMenu(): Promise<void> {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch { text = ''; }
  pasteText(partLines(text) ? text : copiedHere);
}

document.addEventListener('paste', (e) => {
  if (typingIn(e.target) || typingIn(document.activeElement) || anyDialogOpen()) return;
  const text = e.clipboardData?.getData('text/plain') ?? '';
  e.preventDefault();
  pasteText(partLines(text) ? text : copiedHere);
});

export const PICK_MODES = ['one', 'colour', 'part', 'both', 'attached'] as const;
export type PickMode = (typeof PICK_MODES)[number];
let pickMode: PickMode = 'one';

function byKind(mode: PickMode, ids: string[], add: boolean): void {
  const extra = add ? { add: true } : {};
  const one = docStore.placements.get(ids[0] ?? '');
  if (mode === 'colour') void runCommand('select.by_colour', one && ids.length === 1 ? { colour: one.colour, ...extra } : extra);
  else if (mode === 'part') void runCommand('select.by_part', one && ids.length === 1 ? { part: one.part, ...extra } : extra);
  else if (mode === 'both') void runCommand('select.by_part_colour', { ids, ...extra });
  else if (mode === 'attached') void runCommand('select.attached', { ids, ...extra });
}

export function setPickMode(mode: PickMode): void {
  pickMode = mode;
  notice(fill(E.pickModeNow, { mode: E.pickModes[pickMode] ?? pickMode }));
}

const nextPickMode = (): void => setPickMode(PICK_MODES[(PICK_MODES.indexOf(pickMode) + 1) % PICK_MODES.length] ?? 'one');

let sampling = false;

function startSampler(): void {
  stamping = brushing = false;
  sampling = true;
  notice(E.sampling);
}

function sample(id: string): void {
  sampling = false;
  noticeOver(E.sampling);
  const p = docStore.placements.get(id);
  if (p) void runCommand('colours.current', { colour: p.colour });
}

let stamping = false;

function stamp(): void {
  sampling = brushing = false;
  if (some()) { stamping = false; holdCopies(); return; }
  stamping = true;
  notice(E.stamping);
}

function stampFrom(id: string): void {
  stamping = false;
  noticeOver(E.stamping);
  void runCommand('select.set', { ids: [id] });
  holdCopies([id]);
}

let brushing = false;

export type EditTool = 'select' | 'sampler' | 'stamp' | 'brush';

export const editTool = (): EditTool => (sampling ? 'sampler' : stamping ? 'stamp' : brushing ? 'brush' : 'select');

export const pickModeNow = (): PickMode => pickMode;

function startBrush(): void {
  stamping = false;
  sampling = false;
  brushing = true;
  notice(E.brushing);
}

function brushOn(id: string): void {
  const p = docStore.placements.get(id);
  const colour = currentColour();
  if (p && p.colour !== colour) void runCommand('part.recolour', { ids: [id], colour });
}

setPaintPort({
  active: () => brushing,
  done(ids) {
    const colour = currentColour();
    const change = ids.filter((id) => docStore.placements.get(id)?.colour !== colour);
    if (change.length) void runCommand('part.recolour', { ids: change, colour });
  },
});

async function mirror(across: 'x' | 'z'): Promise<void> {
  if (!some()) return;
  try {
    const r = (await api.run('part.mirror', { ids: selected(), across })).result as { placements?: unknown[]; swapped?: unknown[]; not_mirrored?: Array<{ part: string }> };
    const left = (r.not_mirrored ?? []).map((m) => m.part.replace(/\.dat$/i, ''));
    if (left.length) notice(fill(E.notMirrored, { parts: left.join(', ') }), 'info');
    else notice(fill(E.mirrored, { n: r.placements?.length ?? 0, swapped: r.swapped?.length ?? 0 }), 'ok');
  } catch (err) {
    noticeError(err);
  }
}

function selectTool(): void {
  const was = sampling ? E.sampling : stamping ? E.stamping : brushing ? E.brushing : '';
  sampling = stamping = brushing = false;
  aimPivot(false);
  togglePivotTool(false);
  toggleJoinTool(false);
  if (was) noticeOver(was);
}

setClickPort((id, add) => {
  if (brushing && !add) { brushOn(id); return true; }
  if (stamping && !add) { stampFrom(id); return true; }
  if (sampling && !add) { sample(id); return true; }
  if (pickMode === 'one') return false;
  byKind(pickMode, [id], add);
  return true;
});

function escape(): void {
  if (cancelTurn() || cancelDrag() || stepBackJoin()) return;
  if (sampling) { sampling = false; noticeOver(E.sampling); return; }
  if (stamping) { stamping = false; noticeOver(E.stamping); return; }
  if (brushing) { brushing = false; noticeOver(E.brushing); return; }
  if (holding()) { cancelPick(); return; }
  if (pivotAiming()) { aimPivot(false); return; }
  if (some()) { void runCommand('select.clear'); return; }
  if (docStore.state.editing.length > 1) { void runCommand('submodel.leave'); return; }
  togglePivotTool(false);
}

const ZOOM_IN = 0.8;
const inside = (): boolean => docStore.state.editing.length > 1;

function leave(): void {
  if (inside() && !holding()) void runCommand('submodel.leave');
}

setEmptyDoubleClick(leave);

function toggleProjection(): void {
  const x = viewExtras();
  if (!x) return;
  x.setOrthographic(!x.orthographic());
  notice(E.projections[x.orthographic() ? 'orthographic' : 'perspective'] ?? '');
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
  c('select.all', E.all, sel, 'select', 'Mod+A', () => { void runCommand('select.all'); }),
  c('select.invert', E.invert, sel, 'select', 'Mod+I', () => { void runCommand('select.invert'); }),
  c('select.sameColour', E.sameColour, sel, 'palette', undefined, () => byKind('colour', selected(), false), undefined, some),
  c('select.samePart', E.samePart, sel, 'brick', undefined, () => byKind('part', selected(), false), undefined, some),
  c('select.samePartColour', E.samePartColour, sel, 'brick', undefined, () => byKind('both', selected(), false), undefined, some),
  c('select.attached', E.attached, sel, 'group', undefined, () => byKind('attached', selected(), false), undefined, some),
  c('select.pickMode', E.pickMode, sel, 'pick', 'Q', nextPickMode),
  c('colours.sampler', E.sampler, ed, 'pickColour', 'I', startSampler),
  c('edit.stamp', E.stamp, ed, 'stamp', 'C', stamp),
  c('colours.brush', E.brush, ed, 'paint', 'B', startBrush),
  c('edit.handles', E.handles, ed, 'move', 'M', () => setHandles(!handlesOn())),
  c('edit.selectTool', E.selectTool, sel, 'select', 'V', selectTool),
  c('edit.escape', E.escape, sel, 'stepBack', 'Escape', escape),
  c('edit.delete', E.del, ed, 'delete', 'Delete', () => { if (some()) void runCommand('part.delete', { ids: selected() }); }, ['Backspace'], some),
  c('edit.duplicate', E.duplicate, ed, 'duplicate', 'Mod+D', duplicate, undefined, some),
  c('edit.duplicateInPlace', E.duplicateInPlace, ed, 'duplicate', 'Mod+Shift+D', duplicateInPlace, undefined, some),
  c('edit.copy', E.copy, ed, 'copy', 'Mod+C', () => { void copyOut(false); }, undefined, some),
  c('edit.cut', E.cut, ed, 'split', 'Mod+X', () => { void copyOut(true); }, undefined, some),
  { ...c('edit.paste', E.paste, ed, 'paste', 'Mod+V', () => { void pasteFromMenu(); }), native: true },
  c('place.drop', E.drop, ed, 'liftDown', 'Space', () => { void drop(); }, undefined, holding),
  c('edit.turn', E.turn, ed, 'turnRight', 'R', () => turn('y', 1)),
  c('edit.turnBack', E.turnBack, ed, 'turnLeft', 'Shift+R', () => turn('y', -1)),
  c('edit.tip', E.tip, ed, 'tipToward', 'T', () => tipOrRoll('right', 1, false)),
  c('edit.tipBack', E.tipBack, ed, 'tipAway', 'Shift+T', () => tipOrRoll('right', -1, false)),
  c('edit.roll', E.roll, ed, 'rotate', 'Y', () => tipOrRoll('forward', 1, false)),
  c('edit.rollBack', E.rollBack, ed, 'rotate', 'Shift+Y', () => tipOrRoll('forward', -1, false)),
  c('edit.turnStep', TS.by, ed, 'turnRight', 'Alt+R', () => turnByStep('y', 1)),
  c('edit.turnStepBack', TS.byBack, ed, 'turnLeft', 'Alt+Shift+R', () => turnByStep('y', -1)),
  c('edit.tipStep', TS.tip, ed, 'tipToward', 'Alt+T', () => tipOrRoll('right', 1, true)),
  c('edit.tipStepBack', TS.tipBack, ed, 'tipAway', 'Alt+Shift+T', () => tipOrRoll('right', -1, true)),
  c('edit.rollStep', TS.roll, ed, 'rotate', 'Alt+Y', () => tipOrRoll('forward', 1, true)),
  c('edit.rollStepBack', TS.rollBack, ed, 'rotate', 'Alt+Shift+Y', () => tipOrRoll('forward', -1, true)),
  c('edit.turnLeft', TS.left, ed, 'turnLeft', 'Mod+ArrowLeft', () => turn('y', -1)),
  c('edit.turnRight', TS.right, ed, 'turnRight', 'Mod+ArrowRight', () => turn('y', 1)),
  c('edit.turnUp', TS.up, ed, 'tipAway', 'Mod+ArrowUp', () => tipOrRoll('right', -1, false)),
  c('edit.turnDown', TS.down, ed, 'tipToward', 'Mod+ArrowDown', () => tipOrRoll('right', 1, false)),
  c('edit.turnHalfLeft', TS.halfLeft, ed, 'turnLeft', 'Mod+Shift+ArrowLeft', () => turnByStep('y', -1)),
  c('edit.turnHalfRight', TS.halfRight, ed, 'turnRight', 'Mod+Shift+ArrowRight', () => turnByStep('y', 1)),
  c('edit.turnHalfUp', TS.halfUp, ed, 'tipAway', 'Mod+Shift+ArrowUp', () => tipByStep(-1)),
  c('edit.turnHalfDown', TS.halfDown, ed, 'tipToward', 'Mod+Shift+ArrowDown', () => tipByStep(1)),
  c('angle.next', TS.next, S.group.view, 'angle', 'A', nextAngle),
  c('angle.prev', TS.prev, S.group.view, 'angle', 'Shift+A', prevAngle),
  c('edit.arrowsTurn', TS.arrows, S.group.view, 'keyboard', undefined, toggleArrowTurns),
  c('edit.pivotTool', TS.pivot, ed, 'turn', 'J', () => togglePivotTool()),
  c('edit.mirror', E.mirror, ed, 'mirror', undefined, () => { void mirror('x'); }, undefined, some),
  c('edit.mirrorZ', E.mirrorZ, ed, 'mirror', undefined, () => { void mirror('z'); }, undefined, some),
  c('edit.joinTool', S.join.tool, ed, 'join', 'L', () => toggleJoinTool()),
  c('edit.hingeTool', XT.hinge.tool, ed, 'turn', 'Alt+L', toggleHingeTool),
  c('view.connectorRings', S.join.rings, S.group.view, 'join', 'Shift+L', toggleConnectorRings),
  c('edit.nudgeLeft', E.left, ed, 'prev', 'ArrowLeft', () => nudge(-1, 0, 0, false)),
  c('edit.nudgeRight', E.right, ed, 'next', 'ArrowRight', () => nudge(1, 0, 0, false)),
  c('edit.nudgeIn', E.in, ed, 'chevronUp', 'ArrowUp', () => nudge(0, 0, 1, false)),
  c('edit.nudgeOut', E.out, ed, 'chevronDown', 'ArrowDown', () => nudge(0, 0, -1, false)),
  c('edit.nudgeUp', E.up, ed, 'liftUp', 'Shift+ArrowUp', () => nudge(0, -1, 0, false)),
  c('edit.nudgeDown', E.down, ed, 'liftDown', 'Shift+ArrowDown', () => nudge(0, 1, 0, false)),
  c('edit.fineLeft', E.fineLeft, ed, 'prev', 'Alt+ArrowLeft', () => nudge(-1, 0, 0, true)),
  c('edit.fineRight', E.fineRight, ed, 'next', 'Alt+ArrowRight', () => nudge(1, 0, 0, true)),
  c('edit.fineIn', E.fineIn, ed, 'chevronUp', 'Alt+ArrowUp', () => nudge(0, 0, 1, true)),
  c('edit.fineOut', E.fineOut, ed, 'chevronDown', 'Alt+ArrowDown', () => nudge(0, 0, -1, true)),
  c('edit.fineUp', E.fineUp, ed, 'liftUp', 'Alt+Shift+ArrowUp', () => nudge(0, -1, 0, true)),
  c('edit.fineDown', E.fineDown, ed, 'liftDown', 'Alt+Shift+ArrowDown', () => nudge(0, 1, 0, true)),
  c('edit.hide', E.hide, ed, 'hidePart', 'H', () => { if (some()) void runCommand('part.hide', { ids: selected() }); }),
  c('edit.showAll', E.showAll, ed, 'showPart', 'Shift+H', () => { void runCommand('part.show'); }),
  c('edit.hideOthers', E.hideOthers, ed, 'isolate', 'Alt+H', () => { if (some()) void runCommand('part.hide_others', { ids: selected() }); }),
  c('submodel.enterSelected', E.enter, S.group.model, 'submodel', 'Enter', enter),
  c('submodel.leaveLevel', E.leave, S.group.model, 'submodel', undefined, leave, undefined, inside),
  c('view.zoomIn', E.zoomIn, S.group.view, 'fit', 'Mod+=', () => viewExtras()?.zoom(ZOOM_IN), ['Mod+Shift++', 'Mod++']),
  c('view.projection', E.projection, S.group.view, 'cube', 'P', toggleProjection),
  c('view.zoomOut', E.zoomOut, S.group.view, 'fit', 'Mod+-', () => viewExtras()?.zoom(1 / ZOOM_IN), ['Mod+Shift+_']),
);
