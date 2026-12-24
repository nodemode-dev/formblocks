import type { Animation, CameraPath, CustomType, Recipe } from '../../view/anim-types';
import { viewExtras, whenExtras } from '../../view/extras';
import type { Player, PlayStatus } from '../../view/player';
import type { SavedView } from './studio';

/** All the window side of a chained animation needs to draw it, in the shape `anim.get` answers. */
export interface Sequence { animation: Animation; types: CustomType[]; paths: CameraPath[]; views: SavedView[] }
export interface LinkStatus { on: boolean; playing: boolean; time: number; total: number; recording: boolean; previewing: boolean; clip: string | null }

interface Chained {
  startAnimation(seq: Sequence, options?: { speed?: number; loop?: boolean; at?: number; paused?: boolean }): PlayStatus;
  updateAnimation(seq: Sequence): void;
  recordAnimation(seq: Sequence, options?: { speed?: number }): Promise<Blob>;
  previewType(recipe: Recipe, options?: { reverse?: boolean }): void;
}

let mode: 'none' | 'sequence' | 'preview' = 'none';
let speed = 1;
const watchers = new Set<(s: LinkStatus) => void>();

const player = (): (Player & Partial<Chained>) | null => viewExtras()?.player ?? null;

export function linkStatus(): LinkStatus {
  const s = player()?.status();
  return { on: mode === 'sequence', playing: mode === 'sequence' && s?.playing === true, time: mode === 'sequence' ? s?.time ?? 0 : 0, total: s?.duration ?? 0, recording: s?.recording === true, previewing: mode === 'preview', clip: null };
}
export function onLink(fn: (s: LinkStatus) => void): void { watchers.add(fn); }
const tell = (): void => { const s = linkStatus(); for (const fn of watchers) fn(s); };
whenExtras((x) => x.player.onChange((s) => {
  if (!s.kind && mode !== 'none') mode = 'none';
  tell();
}));

export const linkSpeed = (): number => speed;
export function setLinkSpeed(next: number): void { speed = next; player()?.setSpeed(next); tell(); }

export function show(seq: Sequence, at: number, play: boolean): void {
  const p = player();
  if (!p?.startAnimation) return;
  mode = 'sequence';
  p.startAnimation(seq, { speed, loop: seq.animation.loop, at, paused: !play });
  tell();
}
export function update(seq: Sequence): void {
  if (mode === 'sequence') player()?.updateAnimation?.(seq);
}
export function pause(): void { player()?.pause(); }
export function resume(): void { player()?.resume(); }
export function setLoop(on: boolean): void { player()?.setLoop(on); }
export function seek(seconds: number): void {
  const p = player();
  const total = p?.status().duration ?? 0;
  if (p && total) p.seek(Math.min(1, Math.max(0, seconds / total)));
}
export function stop(): void {
  if (mode === 'none') return;
  mode = 'none';
  player()?.stop();
  tell();
}
export function preview(recipe: Recipe, reverse = false): void {
  const p = player();
  if (!p?.previewType) return;
  mode = 'preview';
  p.previewType(recipe, { reverse });
  tell();
}
export function record(seq: Sequence): Promise<Blob> {
  const p = player();
  if (!p?.recordAnimation) return Promise.reject(new Error('The 3D view is not open in this window.'));
  mode = 'sequence';
  return p.recordAnimation(seq, { speed });
}
