import { api } from '../io/api';
import { settings } from '../io/settings';
import type { PointerRay } from '../view/doc-types';
import { showDragGhosts, type DragGhost } from '../view/drag-hub';
import { setJoinPort, showJoinMarks, type JoinMarksSpec } from '../view/join-marks';
import { commands } from './commands';
import { docStore } from './doc-store';
import { notice, noticeOver } from './notice';
import { runCommand } from './run';
import { S, fill } from './strings';

interface Spot { index: number; kind: string; scene: number[]; free: boolean; fits?: boolean }
interface Answer { on: string | null; part?: string; connectors: Spot[]; nearest: number | null }
interface From { id: string; index: number; kind: string; scene: number[] }

const J = S.join;
let on = false;
let from: From | null = null;
let asking = false;
let queued: PointerRay | null = null;
let told = '';

export const joining = (): boolean => on;

export const peeking = (): boolean => settings.value['show_connectors'] === true;

export function toggleConnectorRings(): void {
  const next = !peeking();
  void settings.set({ show_connectors: next }).then((ok) => {
    if (!ok) return;
    if (!next && !on) showJoinMarks(null);
    notice(next ? J.ringsOn : J.ringsOff);
  });
}

const kindWord = (kind: string): string => J.kinds[kind] ?? kind.replace(/_/g, ' ');

function say(text: string): void {
  if (told) noticeOver(told);
  told = text;
  notice(text);
}

function marks(answer: Answer | null): JoinMarksSpec | null {
  const chosen = from?.scene ?? null;
  if (!answer?.on || (from && answer.on === from.id)) return chosen ? { free: [], taken: [], near: null, chosen } : null;
  const usable = answer.connectors.filter((c) => !from || c.fits);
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
    const answer = await api.run('part.connector_at', params);
    return answer.result as Answer;
  } catch {
    return null;
  }
}

interface FitMove { id: string; position: number[]; rotation: number[] }
interface FitAnswer { moves: FitMove[]; blocked: boolean; overlaps: Array<{ a: string; b: string; depth: number }> }

let previewKey = '';
let previewToken = 0;

function clearPreview(): void {
  previewToken++;
  if (!previewKey) return;
  previewKey = '';
  showDragGhosts(null);
}

async function preview(answer: Answer | null): Promise<void> {
  const target = from && answer?.on && answer.on !== from.id ? answer.connectors.find((c) => c.index === answer.nearest && c.fits) : undefined;
  if (!from || !answer?.on || !target) { clearPreview(); return; }
  const key = `${from.id}:${from.index}>${answer.on}:${target.index}`;
  if (key === previewKey) return;
  previewKey = key;
  const token = ++previewToken;
  try {
    const got = (await api.run('part.join_fit', { part: from.id, connector: from.index, to: answer.on, to_connector: target.index })).result as FitAnswer;
    if (token !== previewToken || !on) return;
    const ghosts: DragGhost[] = [];
    for (const m of got.moves) {
      const p = docStore.placements.get(m.id);
      if (p) ghosts.push({ id: m.id, part: p.part, colour: p.colour, position: m.position, rotation: m.rotation, blocked: got.blocked, marks: [] });
    }
    showDragGhosts(ghosts.length ? ghosts : null);
    if (got.blocked) say(fill(J.wouldOverlap, { with: got.overlaps.map((o) => o.b).join(', ') }));
  } catch {
    if (token === previewToken) { previewKey = ''; showDragGhosts(null); }
  }
}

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

async function click(ray: PointerRay): Promise<void> {
  const answer = await ask(ray);
  if (!on) return;
  if (!answer?.on) { say(from ? J.pickTo : J.pickFrom); return; }
  const spot = answer.connectors.find((c) => c.index === answer.nearest && (!from || c.fits));
  if (!from) {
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
  clearPreview();
  showJoinMarks(null);
  if (await runCommand('part.join', { part: was.id, connector: was.index, to: answer.on, to_connector: spot.index })) {
    if (told) noticeOver(told);
    told = '';
    notice(fill(J.joined, { id: was.id, to: answer.on }));
  } else if (on) {
    from = was;
    showJoinMarks(marks(null));
  }
}

export function toggleJoinTool(next = !on): void {
  if (next === on) return;
  if (next) commands.run('edit.selectTool');
  on = next;
  from = null;
  clearPreview();
  showJoinMarks(null);
  if (on) say(J.pickFrom);
  else if (told) { noticeOver(told); told = ''; }
}

export function stepBackJoin(): boolean {
  if (!on) return false;
  if (from) {
    from = null;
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
