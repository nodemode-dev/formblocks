export interface FitItem { id: string; open: boolean; grows: boolean; size: number | null; least: number; first: number; most: number; step: number }
export interface Fitted { body: number; fills: boolean; squeezed: boolean; gone: boolean }

export function elasticOf(items: FitItem[]): string[] {
  const open = items.filter((i) => i.open);
  const free = open.filter((i) => i.grows && i.size === null);
  if (free.length) return free.map((i) => i.id);
  const last = open.filter((i) => i.grows).pop() ?? open[0];
  return last ? [last.id] : [];
}

const TIGHT = 56;
const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

export function fit(items: FitItem[], tall: number, head: number, held: string | null, opened: string[]): Map<string, Fitted> {
  const elastic = elasticOf(items);
  const late = (id: string): number => opened.indexOf(id);
  const main = [...elastic].sort((a, b) => late(b) - late(a))[0] ?? null;
  const size = new Map<string, number>();
  for (const i of items) size.set(i.id, !i.open ? 0 : elastic.includes(i.id) ? i.least : clamp(i.size ?? i.first, i.least, i.most));
  const get = (id: string): number => size.get(id) ?? 0;
  const place = new Map(items.map((i, n) => [i.id, n]));
  const givers = items.filter((i) => i.open && i.id !== main)
    .sort((a, b) => Number(a.id === held) - Number(b.id === held) || late(a.id) - late(b.id) || (place.get(b.id) ?? 0) - (place.get(a.id) ?? 0));
  const room = tall - items.length * head;
  let over = items.reduce((sum, i) => sum + get(i.id), 0) - room;
  for (const i of givers) {
    if (over <= 0) break;
    const cut = clamp(get(i.id) - i.least, 0, over);
    size.set(i.id, get(i.id) - cut);
    over -= cut;
  }
  const squeezed = new Set<string>();
  const fold = (id: string): void => {
    over -= get(id);
    size.set(id, 0);
    squeezed.add(id);
  };
  for (const i of givers) {
    if (over <= 0 || i.id === held) break;
    fold(i.id);
  }
  const holds = held !== null && over > 0 && items.some((i) => i.id === held && i.open);
  if (holds) for (const i of items) if (i.open && i.id !== held && !squeezed.has(i.id)) fold(i.id);
  for (const i of givers) {
    if (squeezed.has(i.id) || elastic.includes(i.id) || i.step <= 0) continue;
    size.set(i.id, i.least + Math.floor((get(i.id) - i.least) / i.step) * i.step);
  }
  const fillers = holds ? [held as string] : elastic.filter((id) => !squeezed.has(id));
  const spare = room - items.reduce((sum, i) => sum + get(i.id), 0);
  for (const id of fillers) size.set(id, Math.max(0, get(id) + spare / fillers.length));
  const bare = holds && get(held as string) < TIGHT;
  if (bare) size.set(held as string, Math.max(0, tall - head));
  return new Map(items.map((i) => [i.id, { body: Math.round(get(i.id)), fills: fillers.includes(i.id), squeezed: squeezed.has(i.id), gone: bare && i.id !== held }]));
}

export function edgeAt(items: FitItem[], fitted: Map<string, Fitted>, at: number): { grow: string; dir: 1 | -1; keep: string } | null {
  const live = (i: FitItem | undefined): i is FitItem => !!i && i.open && !fitted.get(i.id)?.squeezed;
  const fills = (i: FitItem | undefined): boolean => !!i && !!fitted.get(i.id)?.fills;
  const above = items.slice(0, at).filter(live);
  const below = items.slice(at).filter(live);
  const under = below.find(fills);
  if (under) {
    const up = above[above.length - 1];
    return up ? { grow: up.id, dir: 1, keep: under.id } : null;
  }
  const over = [...above].reverse().find(fills);
  const down = below[0];
  return over && down ? { grow: down.id, dir: -1, keep: over.id } : null;
}
