import { api } from '../io/api';
import { settings } from '../io/settings';
import { commands } from './commands';
import { docStore } from './doc-store';
import { isFrozen } from './freeze';
import { viewport, whenViewport } from './model-view';
import { notice, noticeError } from './notice';
import { runCommand } from './run';
import { S, fill } from './strings';

const T = S.status;

interface Pair { a: string; b: string; depth: number; kind: string }
interface Checked { overlaps: Pair[]; count: number; nested_count: number; nested_listed: boolean; nested?: Pair[] }

const nestedOn = (): boolean => settings.value.overlap_nested === true;
const marksOn = (): boolean => settings.value.overlap_marks !== false;
const marking_ = (): boolean => settings.value.overlap === true && marksOn();

function summary(found: Checked): string {
  const deepest = Math.max(0, ...found.overlaps.map((p) => p.depth));
  const depth = Math.round(deepest * 10) / 10;
  const real = found.count === 0 ? T.check.none : fill(found.count === 1 ? T.check.one : T.check.some, { n: found.count, depth });
  if (!found.nested_count) return `${real} · ${T.check.nestedNone}`;
  return `${real} · ${fill(T.check.nested, { n: found.nested_count })} ${found.nested_listed ? T.check.counted : T.check.apart}`;
}

async function review(): Promise<void> {
  try {
    const found = (await api.run('overlap.check', {})).result as Checked;
    const shown = [...found.overlaps, ...(found.nested ?? [])];
    await runCommand('select.set', { ids: [...new Set(shown.flatMap((p) => [p.a, p.b]))].filter((id) => !isFrozen(id)) });
    notice(summary(found), found.count ? 'info' : 'ok');
  } catch (err) {
    noticeError(err);
  }
}

let marking = false;
let again = false;
let wasOn = false;

async function mark(): Promise<void> {
  if (!marking_()) { viewport()?.setOverlaps([]); return; }
  if (!viewport() || !docStore.ready) return;
  if (marking) { again = true; return; }
  marking = true;
  try {
    do {
      again = false;
      const found = (await api.run('overlap.check', { nested: false })).result as Checked;
      viewport()?.setOverlaps(marking_() ? [...new Set(found.overlaps.flatMap((p) => [p.a, p.b]))] : []);
    } while (again);
  } catch {
    viewport()?.setOverlaps([]);
  } finally {
    marking = false;
  }
}

docStore.onChange((c) => {
  if (c.reset) viewport()?.setOverlaps([]);
  if (c.reset || c.submodels || c.touched.size || c.removed.size) void mark();
});
settings.onChange(() => {
  if (marking_() === wasOn) return;
  wasOn = marking_();
  void mark();
});
whenViewport(() => { void mark(); });

commands.add(
  { id: 'overlap.marks.toggle', title: T.marks.title, summary: T.marks.summary, icon: 'overlapMarks', group: S.group.view, checked: marksOn, run: () => { void runCommand('overlap.marks_toggle').then(() => settings.refresh()); } },
  { id: 'overlap.nested.toggle', title: T.nested.title, summary: T.nested.summary, icon: 'nested', group: S.group.view, checked: nestedOn, run: () => { void runCommand('overlap.nested_toggle').then(() => settings.refresh()); } },
  { id: 'overlap.review', title: T.check.title, summary: T.check.summary, icon: 'overlap', group: S.group.model, run: () => { void review(); } },
);
