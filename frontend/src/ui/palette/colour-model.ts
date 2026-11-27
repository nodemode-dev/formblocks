import type { Colour } from './types';

export const GROUPS = ['solid', 'transparent', 'chrome', 'pearl', 'metallic', 'rubber', 'material'] as const;
export const HUES = ['reds', 'oranges', 'yellows', 'greens', 'blues', 'purples', 'pinks', 'browns', 'greys'] as const;
const RECENT_LIMIT = 12;

export interface Filter { hue: string; text: string }

export function grouped(colours: Colour[]): Map<string, Colour[]> {
  const groups = new Map<string, Colour[]>();
  for (const g of GROUPS) groups.set(g, []);
  for (const c of colours) {
    const list = groups.get(c.group) ?? groups.get('solid');
    list?.push(c);
  }
  return groups;
}

export function hueSample(colours: Colour[], hue: string): Colour | null {
  return colours.find((c) => c.hue === hue && c.group === 'solid') ?? colours.find((c) => c.hue === hue) ?? null;
}

function words(text: string): string[] {
  return text.toLowerCase().split(/[\s_]+/).filter(Boolean);
}

export function matches(colour: Colour, filter: Filter): boolean {
  if (filter.hue && colour.hue !== filter.hue) return false;
  const asked = words(filter.text);
  if (asked.length === 0) return true;
  if (asked.length === 1 && /^\d+$/.test(asked[0] ?? '') && String(colour.code) === asked[0]) return true;
  const own = words(`${colour.label} ${colour.name} ${colour.finish}`);
  return asked.every((w) => own.some((o) => o.startsWith(w)));
}

export function pushRecent(list: number[], code: number): number[] {
  return [code, ...list.filter((c) => c !== code)].slice(0, RECENT_LIMIT);
}

export function finishOf(colour: Colour): string {
  if (colour.finish) return colour.finish;
  return colour.group === 'transparent' ? 'TRANSPARENT' : colour.group === 'solid' ? '' : colour.group.toUpperCase();
}
