import { api, type Colour, type ColourTable, type PartInfo } from './api';
import { library } from './library';

let table: Promise<ColourTable> | null = null;
const byCode = new Map<number, Colour>();
const colourWaiters = new Set<() => void>();

export function colourTable(): Promise<ColourTable> {
  table ??= api.colours().then((t) => {
    byCode.clear();
    for (const c of t.colours) byCode.set(c.code, c);
    for (const fn of colourWaiters) fn();
    return t;
  }, (err: unknown) => { table = null; throw err; });
  return table;
}

export function colourOf(code: number): Colour | undefined { return byCode.get(code); }

export function onColours(fn: () => void): void { colourWaiters.add(fn); }

const parts = new Map<string, PartInfo | null>();
const asking = new Map<string, Promise<PartInfo | null>>();

const keyOf = (part: string): string => part.toLowerCase().replace(/\.dat$/, '');

export function partInfo(part: string): PartInfo | null | undefined { return parts.get(keyOf(part)); }

export function askPart(part: string): Promise<PartInfo | null> {
  const k = keyOf(part);
  if (parts.has(k)) return Promise.resolve(parts.get(k) ?? null);
  let p = asking.get(k);
  if (!p) {
    p = api.part(k).then((info) => info, () => null).then((info) => {
      parts.set(k, info);
      asking.delete(k);
      return info;
    });
    asking.set(k, p);
  }
  return p;
}

library.onChange((s) => {
  if (!s?.found) return;
  if (!byCode.size) { table = null; void colourTable().catch(() => undefined); }
  for (const [k, v] of parts) if (v === null) parts.delete(k);
});
