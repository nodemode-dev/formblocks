import { api } from '../io/api';
import type { PointerRay } from '../view/doc-types';
import { setJoinPort, showJoinMarks, type JoinMarksSpec } from '../view/join-marks';
import { commands } from './commands';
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

async function hover(ray: PointerRay): Promise<void> {
  if (asking) { queued = ray; return; }
  asking = true;
  const answer = await ask(ray);
  asking = false;
  if (!on) return;
  showJoinMarks(marks(answer));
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
  showJoinMarks(null);
  if (on) say(J.pickFrom);
  else if (told) { noticeOver(told); told = ''; }
}

export function stepBackJoin(): boolean {
  if (!on) return false;
  if (from) {
    from = null;
    showJoinMarks(null);
    say(J.pickFrom);
    return true;
  }
  toggleJoinTool(false);
  return true;
}

setJoinPort({
  active: () => on,
  hover: (ray) => { void hover(ray); },
  click: (ray) => { void click(ray); },
  leave: () => showJoinMarks(marks(null)),
});
