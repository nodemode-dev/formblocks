import type { Clip, Recipe } from '../../view/anim-types';
import { viewExtras, whenExtras } from '../../view/extras';
import type { Player } from '../../view/player';
import type { Sequence } from '../../view/sequence';

export interface LinkStatus { on: boolean; playing: boolean; time: number; recording: boolean; previewing: boolean }

let speed = 1;
let starting = false;
const watchers = new Set<(s: LinkStatus) => void>();
const player = (): Player | null => viewExtras()?.player ?? null;

export function linkStatus(): LinkStatus {
  const s = player()?.status();
  const on = s?.kind === 'animation';
  return { on, playing: on && s.playing, time: on ? s.at : 0, recording: s?.recording === true, previewing: s?.kind === 'preview' };
}
export function onLink(fn: (s: LinkStatus) => void): void { watchers.add(fn); }
const tell = (): void => { if (starting) return; const s = linkStatus(); for (const fn of watchers) fn(s); };
whenExtras((x) => x.player.onChange(tell));

export const linkSpeed = (): number => speed;
export function setLinkSpeed(next: number): void { speed = next; player()?.setSpeed(next); }

export function show(seq: Sequence, at: number, play: boolean): void {
  starting = true;
  try { player()?.startAnimation(seq, { speed, at, paused: !play }); } finally { starting = false; }
  tell();
}
export function update(seq: Sequence): void { player()?.updateAnimation(seq); }
export function pause(): void { player()?.pause(); }
export function resume(): void { player()?.resume(); }
export function setLoop(on: boolean): void { player()?.setLoop(on); }
export function seek(seconds: number): void { player()?.seekTo(seconds); }
export function stop(): void {
  const s = linkStatus();
  if (s.on || s.previewing) player()?.stop();
}
export function preview(recipe: Recipe, reverse = false): void { player()?.previewType(recipe, { reverse }); }
export function record(seq: Sequence): Promise<Blob> {
  return player()?.recordAnimation(seq, { speed }) ?? Promise.reject(new Error('The 3D view is not open in this window.'));
}
/** Seconds a clip's type takes on its parts when no length is set. */
export function ownSeconds(seq: Sequence, clip: Clip): number | null {
  const animation = { ...seq.animation, camera: [], clips: [{ ...clip, length: null, speed: 1, delay: 0, hold: 0 }] };
  return player()?.infoAnimation({ ...seq, animation }).clips[0]?.play ?? null;
}
