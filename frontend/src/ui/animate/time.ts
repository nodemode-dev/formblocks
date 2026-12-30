import type { Animation, Clip, CustomType, Recipe } from '../../view/anim-types';

export interface Slot { id: string; start: number; end: number; play: number; delay: number; hold: number }
export interface Layout { clips: Slot[]; clipEnd: number; content: number; total: number }

/** What the length of a clip without one depends on; the player link answers it once the model is drawn. */
export type OwnLength = (clip: Clip) => number;

export function guessLength(recipe: Recipe | null, count: number, groups: Record<Recipe['group'], number>): number {
  if (!recipe) return 3;
  const n = Math.max(1, recipe.group === 'part' ? count : groups[recipe.group]);
  if (recipe.group === 'part') return n > 1 ? Math.min(40, Math.max(4, 2 + n * 0.25)) : recipe.each;
  return Math.min(120, recipe.each + (n - 1) * (recipe.each * (1 - recipe.overlap) + recipe.pause));
}

export function layoutOf(anim: Animation, own: OwnLength): Layout {
  let end = 0;
  const clips = anim.clips.map((c, i) => {
    const play = Math.max(0.05, (c.length ?? own(c)) / c.speed);
    const over = i > 0 && c.join.how !== 'cut' ? Math.min(c.join.seconds, end) : 0;
    const start = end - over;
    const stop = start + c.delay + play + c.hold;
    end = Math.max(end, stop);
    return { id: c.id, start, end: stop, play, delay: c.delay, hold: c.hold };
  });
  const content = Math.max(end, 0, ...anim.camera.map((m) => m.start + m.length), ...(anim.moves ?? []).map((m) => m.keys[m.keys.length - 1]?.at ?? 0));
  return { clips, clipEnd: end, content, total: content + anim.endHold };
}

export const typeOf = (types: CustomType[], type: string): CustomType | undefined => (type.startsWith('custom:') ? types.find((t) => t.id === type.slice(7)) : undefined);
export const tenth = (n: number): number => Math.round(n * 10) / 10;
export const secs = (n: number): string => (n >= 100 ? n.toFixed(0) : n.toFixed(1));
