import type { Animation } from '../../view/anim-types';
import { viewExtras } from '../../view/extras';
import type { Sequence } from '../../view/sequence';
import { docStore } from '../doc-store';
import { onWorkspace } from '../workspaces';
import { bindHosts, tellPath, tellPlayhead } from './hosts';
import * as link from './player-link';
import { addMove, bindMeasure, hasParts, layout, moveOf, onStudio, recipeOf, studio } from './studio';

const viewReady = (): boolean => (viewExtras()?.stats().instances ?? 0) > 0;
let head = 0;
let holder: string | null = null;
let due = 0;
const watchers = new Set<() => void>();

/** Fires when the playhead moved, or playing began or ended. */
export function onStage(fn: () => void): void { watchers.add(fn); }
const tell = (): void => {
  for (const fn of watchers) fn();
  tellPlayhead(head);
};

export const headAt = (): number => head;
export const playing = (): boolean => link.linkStatus().playing;
export const staged = (): boolean => link.linkStatus().on;
export const previewing = (): boolean => link.linkStatus().previewing;
export const recording =(): boolean => link.linkStatus().recording;

export const sequence = (): Sequence => ({ animation: studio.anim as Animation, types: [...studio.types, ...studio.guests], paths: studio.paths, views: studio.views.filter((v) => v.scene) as unknown as Sequence['views'] });

export function playFrom(seconds: number): void {
  if (!studio.anim?.clips.length || !hasParts() || recording()) return;
  head = seconds;
  holder = studio.anim.id;
  link.show(sequence(), seconds, true);
  tell();
}
export function toggle(): void {
  if (recording()) return;
  const s = link.linkStatus();
  if (s.playing) { link.pause(); return; }
  if (!s.on) { playFrom(head >= layout().total - 0.05 ? 0 : head); return; }
  if (head >= layout().total - 0.02) playFrom(0);
  else link.resume();
}
export function seek(seconds: number): void {
  if (!studio.anim?.clips.length || recording()) return;
  const to = Math.max(0, Math.min(layout().total, seconds));
  if (link.linkStatus().playing) link.pause();
  if (!link.linkStatus().on) {
    if (!hasParts()) return;
    holder = studio.anim.id;
    link.show(sequence(), to, false);
  } else link.seek(to);
  head = to;
  tell();
}
export function stopStage(): void {
  link.stop();
  head = 0;
  tell();
}
export function previewType(type: string): void {
  const r = recipeOf(type);
  if (r) link.preview(r, studio.kinds.find((k) => k.id === type)?.reverse === true);
}

const measured = new Map<string, number>();
let measuredAt = -1;
bindMeasure((clip) => {
  if (!studio.anim) return null;
  if (measuredAt !== docStore.state.revision || measured.size > 500) { measured.clear(); measuredAt = docStore.state.revision; }
  const key = JSON.stringify([clip.type, clip.scope, recipeOf(clip.type)]);
  const held = measured.get(key);
  if (held !== undefined) return held;
  if (!viewReady()) return null;
  const found = link.ownSeconds(sequence(), clip);
  if (found !== null) measured.set(key, found);
  return found;
});

link.onLink((s) => {
  if (s.on) head = s.time;
  tell();
});
onStudio((what) => {
  if (what === 'pick') {
    const p = studio.pick;
    const source = p.what === 'camera' ? moveOf(p.id)?.source : undefined;
    tellPath(source?.kind === 'path' ? source.path : null);
  }
  if (what !== 'anim' && what !== 'library') return;
  if (!link.linkStatus().on) {
    if (head > layout().total) { head = layout().total; tell(); }
    return;
  }
  if (!studio.anim || (holder && studio.anim.id !== holder)) { stopStage(); return; }
  holder = studio.anim.id;
  if (due) return;
  due = requestAnimationFrame(() => {
    due = 0;
    if (studio.anim && link.linkStatus().on) link.update(sequence());
  });
});
docStore.onChange((c) => {
  if ((c.reset || c.touched.size || c.removed.size) && !recording()) stopStage();
});
onWorkspace((id, before) => { if (before === 'animate' && id !== 'animate') stopStage(); });
bindHosts({ add: (source, length) => { addMove(source, length, head); }, playhead: headAt });
