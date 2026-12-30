import { api } from '../io/api';
import { settings } from '../io/settings';
import type { PointerRay } from '../view/doc-types';
import { showDragGhosts, type DragGhost } from '../view/drag-hub';
import { setJoinPort, showJoinMarks, type JoinMarksSpec } from '../view/join-marks';
import { commands } from './commands';
import { docStore } from './doc-store';
import { XT } from './extra-strings';
import { isFrozen } from './freeze';
import { notice, noticeOver } from './notice';
import { cancelPick, heldPick, setPickTaker } from './placing';
import { runCommand } from './run';
import { S, fill } from './strings';
import { TL } from './tool-strings';

interface Spot { index: number; kind: string; scene: number[]; free: boolean; fits?: boolean }
interface Answer { on: string | null; part?: string; connectors: Spot[]; nearest: number | null }
interface From { id: string; index: number; kind: string; scene: number[] }
interface Fresh { part: string; colour: number; connector: number | null }

const J = S.join;
let on = false;
/** Nothing is moved to its place: the hinges that already hold the two parts are turned until they meet. */
let hinges = false;
let from: From | null = null;
let fresh: Fresh | null = null;
let way = 0;
let target: { on: string; index: number } | null = null;
let choices: number[] = [];
let asking = false;
let queued: PointerRay | null = null;
let told = '';

export const joining = (): boolean => on;

export const peeking = (): boolean => settings.value['show_connectors'] === true;

export function toggleConnectorRings(): void {
  void runCommand('view.connectors_toggle').then(async (ok) => {
    if (!ok) return;
    await settings.refresh();
    if (!peeking() && !on) showJoinMarks(null);
    notice(peeking() ? J.ringsOn : J.ringsOff);
  });
}

settings.onChange(() => { if (!peeking() && !on) showJoinMarks(null); });

const kindWord = (kind: string): string => J.kinds[kind] ?? kind.replace(/_/g, ' ');

function say(text: string): void {
  if (told) noticeOver(told);
  told = text;
  notice(text);
}

function marks(answer: Answer | null): JoinMarksSpec | null {
  const chosen = from?.scene ?? null;
  if (!answer?.on || (from && answer.on === from.id)) return chosen ? { free: [], taken: [], near: null, chosen } : null;
  const usable = answer.connectors.filter((c) => (!from && !fresh) || c.fits);
  const near = usable.find((c) => c.index === answer.nearest) ?? null;
  return {
    free: usable.filter((c) => c.free && c !== near).map((c) => c.scene),
    taken: usable.filter((c) => !c.free && c !== near).map((c) => c.scene),
    near: near?.scene ?? null,
    chosen,
  };
}

async function ask(ray: PointerRay): Promise<Answer | null> {
  try {
    const params: Record<string, unknown> = { origin: ray.origin, direction: ray.dir };
    if (from) params['kind'] = from.kind;
    else if (fresh) params['part'] = fresh.part;
    const answer = await api.run('part.connector_at', params);
    return answer.result as Answer;
  } catch {
    return null;
  }
}

interface FitMove { id: string; position: number[]; rotation: number[] }
interface Overlaps { blocked: boolean; overlaps: Array<{ a: string; b: string; depth: number }>; way: number; ways: number }
interface FitAnswer extends Overlaps { moves: FitMove[] }
interface NewFit extends Overlaps { pose: FitMove; connector: number; connectors: number[] }

let previewKey = '';
let previewToken = 0;

function clearPreview(): void {
  previewToken++;
  target = null;
  if (!previewKey) return;
  previewKey = '';
  showDragGhosts(null);
}

const QUIET_MS = 3000;
let quietUntil = 0;

function tellWays(got: Overlaps): void {
  if (Date.now() < quietUntil) return;
  if (got.blocked) say(fill(J.wouldOverlap, { with: got.overlaps.map((o) => o.b).join(', ') }));
  else say(fill(fresh ? J.waysNew : J.ways, { way: got.way + 1, ways: got.ways, part: fresh?.part.replace(/\.dat$/i, '') ?? '' }));
}

async function preview(answer: Answer | null, force = false): Promise<void> {
  const mover = from ? from.id : null;
  const spot = (from || fresh) && answer?.on && answer.on !== mover ? answer.connectors.find((c) => c.index === answer.nearest && c.fits) : undefined;
  if (!(from || fresh) || !answer?.on || !spot) { clearPreview(); return; }
  if (!target || target.on !== answer.on || target.index !== spot.index) {
    way = 0;
    if (fresh) fresh.connector = null;
  }
  target = { on: answer.on, index: spot.index };
  await showPreview(force);
}

async function showPreview(force = false): Promise<void> {
  const t = target;
  if (!t || !(from || fresh)) return;
  const key = from ? `${from.id}:${from.index}>${t.on}:${t.index}#${way}` : `${fresh?.part}:${fresh?.connector}>${t.on}:${t.index}#${way}`;
  if (key === previewKey && !force) return;
  previewKey = key;
  const token = ++previewToken;
  try {
    if (from) {
      const got = (await api.run(hinges ? 'part.hinge_align_fit' : 'part.join_fit', { part: from.id, connector: from.index, to: t.on, to_connector: t.index, way })).result as FitAnswer;
      if (token !== previewToken || !on) return;
      const ghosts: DragGhost[] = [];
      for (const m of got.moves) {
        const p = docStore.placements.get(m.id);
        if (p) ghosts.push({ id: m.id, part: p.part, colour: p.colour, position: m.position, rotation: m.rotation, blocked: got.blocked, marks: [] });
      }
      showDragGhosts(ghosts.length ? ghosts : null);
      tellWays(got);
    } else if (fresh) {
      const params: Record<string, unknown> = { part: fresh.part, to: t.on, to_connector: t.index, way };
      if (fresh.connector !== null) params['connector'] = fresh.connector;
      const got = (await api.run('part.place_joined_fit', params)).result as NewFit;
      if (token !== previewToken || !on || !fresh) return;
      choices = got.connectors;
      fresh.connector = got.connector;
      showDragGhosts([{ id: '__join_new__', part: fresh.part, colour: fresh.colour, position: got.pose.position, rotation: got.pose.rotation, blocked: got.blocked, marks: [] }]);
      tellWays(got);
    }
  } catch {
    if (token === previewToken) { previewKey = ''; showDragGhosts(null); }
  }
}

function cycle(stepWay: number, stepConnector: number): boolean {
  if (!on || !target) return false;
  if (stepWay) way += stepWay;
  if (stepConnector && fresh && choices.length > 1) {
    const at = Math.max(0, choices.indexOf(fresh.connector ?? choices[0] ?? 0));
    fresh.connector = choices[(at + stepConnector + choices.length) % choices.length] ?? null;
    way = 0;
  }
  if (way < 0) way += 1000;
  void showPreview(true);
  return true;
}

window.addEventListener('keydown', (e) => {
  if (!on || !target || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  const steps: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  const s = steps[e.key];
  if (!s || !cycle(s[0], s[1])) return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);

async function hover(ray: PointerRay): Promise<void> {
  if (asking) { queued = ray; return; }
  asking = true;
  const answer = await ask(ray);
  asking = false;
  if (!on && !peeking()) return;
  showJoinMarks(marks(answer));
  if (on) void preview(answer);
  const next = queued;
  queued = null;
  if (next) void hover(next);
}

async function placeFresh(answer: Answer): Promise<void> {
  const f = fresh;
  if (!f || !answer.on) return;
  const spot = answer.connectors.find((c) => c.index === answer.nearest && c.fits);
  if (!spot) { say(fill(J.noFitNew, { part: f.part.replace(/\.dat$/i, '') })); return; }
  const params: Record<string, unknown> = { part: f.part, colour: f.colour, to: answer.on, to_connector: spot.index, way: target && target.on === answer.on && target.index === spot.index ? way : 0 };
  if (f.connector !== null) params['connector'] = f.connector;
  clearPreview();
  if (await runCommand('part.place_joined', params)) {
    quietUntil = Date.now() + QUIET_MS;
    say(fill(J.placedNew, { part: f.part.replace(/\.dat$/i, ''), to: answer.on }));
  }
}

async function click(ray: PointerRay): Promise<void> {
  const answer = await ask(ray);
  if (!on) return;
  if (fresh) {
    if (!answer?.on) { say(fill(J.pickToNew, { part: fresh.part.replace(/\.dat$/i, '') })); return; }
    await placeFresh(answer);
    return;
  }
  if (!answer?.on) { say(from ? J.pickTo : J.pickFrom); return; }
  const spot = answer.connectors.find((c) => c.index === answer.nearest && (!from || c.fits));
  if (!from) {
    if (isFrozen(answer.on)) { say(TL.freeze.say); return; }
    if (!spot) { say(J.none); return; }
    from = { id: answer.on, index: spot.index, kind: spot.kind, scene: spot.scene };
    showJoinMarks(marks(null));
    say(fill(J.chosen, { kind: kindWord(spot.kind), id: answer.on }));
    return;
  }
  if (answer.on === from.id) { say(J.same); return; }
  if (!spot) { say(fill(J.noFit, { kind: kindWord(from.kind) })); return; }
  const was = from;
  from = null;
  showJoinMarks(null);
  const chosenWay = target && target.on === answer.on && target.index === spot.index ? way : 0;
  clearPreview();
  if (await runCommand(hinges ? 'part.hinge_align' : 'part.join', { part: was.id, connector: was.index, to: answer.on, to_connector: spot.index, way: chosenWay })) {
    if (told) noticeOver(told);
    told = '';
    notice(fill(hinges ? XT.hinge.done : J.joined, { id: was.id, to: answer.on }));
  } else if (on) {
    from = was;
    showJoinMarks(marks(null));
  }
}

function takeNew(part: string, colour: number): void {
  from = null;
  fresh = { part, colour, connector: null };
  way = 0;
  clearPreview();
  showJoinMarks(null);
  say(fill(J.pickToNew, { part: part.replace(/\.dat$/i, '') }));
}

export const aligning = (): boolean => on && hinges;

export function toggleHingeTool(): void {
  if (aligning()) { toggleJoinTool(false); return; }
  toggleJoinTool(false);
  cancelPick();
  toggleJoinTool(true, true);
}

export function toggleJoinTool(next = !on, turnHinges = false): void {
  if (next === on) {
    if (!on || !hinges || turnHinges) return;
    toggleJoinTool(false);
    next = true;
  }
  const holdingNew = next && !turnHinges ? heldPick() : null;
  if (next) commands.run('edit.selectTool');
  if (holdingNew) cancelPick();
  on = next;
  hinges = next && turnHinges;
  from = null;
  fresh = null;
  way = 0;
  clearPreview();
  showJoinMarks(null);
  if (on && holdingNew) takeNew(holdingNew.part, holdingNew.colour);
  else if (on) say(hinges ? XT.hinge.pick : J.pickFrom);
  else if (told) { noticeOver(told); told = ''; }
}

setPickTaker((part, colour) => {
  if (!on || hinges) return false;
  takeNew(part, colour);
  return true;
});

export function stepBackJoin(): boolean {
  if (!on) return false;
  if (from || fresh) {
    from = null;
    fresh = null;
    way = 0;
    clearPreview();
    showJoinMarks(null);
    say(J.pickFrom);
    return true;
  }
  toggleJoinTool(false);
  return true;
}

setJoinPort({
  active: () => on,
  peeking,
  hover: (ray) => { void hover(ray); },
  click: (ray) => { void click(ray); },
  leave: () => { clearPreview(); showJoinMarks(on ? marks(null) : null); },
});
