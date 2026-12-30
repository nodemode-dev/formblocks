import { bytes, call } from '../../io/api';

export interface Preset { id: string; name: string; about: string; shelf: string; colour: string; text: string }
export interface Shelf { name: string; count: number }
export interface Library { presets: Preset[]; shelves: Shelf[]; byId: Map<string, Preset> }

type Row = [id: string, name: string, about: string, shelf: string, colour: string, gain: number, metal: boolean];

export const YOURS = 'Yours';

let asked: Promise<Library> | null = null;
let have: Library | null = null;

export function library(): Promise<Library> {
  asked ??= call<{ materials: Row[]; shelves: Shelf[] }>('GET', '/api/materials').then(({ materials, shelves }) => {
    const presets = materials.map(([id, name, about, shelf, colour]) => ({ id, name, about, shelf, colour, text: `${name} ${about} ${shelf}`.toLowerCase() }));
    have = { presets, shelves, byId: new Map(presets.map((p) => [p.id, p])) };
    return have;
  });
  asked.catch(() => { asked = null; });
  return asked;
}

/** Reads the list again, after a preset of the person's own was made, renamed or thrown away. */
export function forgetLibrary(): void { asked = null; }

export function nameOf(id: string): string {
  const known = have?.byId.get(id)?.name;
  if (known) return known;
  const text = id.slice(id.indexOf('/') + 1).replace(/[_-]+/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function find(lib: Library, words: string, shelf: string): Preset[] {
  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean);
  const from = shelf ? lib.presets.filter((p) => p.shelf === shelf) : lib.presets;
  if (!wanted.length) return from;
  const named: Preset[] = [];
  const told: Preset[] = [];
  for (const p of from) {
    if (!wanted.every((w) => p.text.includes(w))) continue;
    const name = p.name.toLowerCase();
    (wanted.every((w) => name.includes(w)) ? named : told).push(p);
  }
  return [...named, ...told];
}

const KEPT = 400;
const AT_ONCE = 6;
const pictures = new Map<string, string>();
const waiting = new Map<string, (url: string) => void>();
let running = 0;

function next(): void {
  while (running < AT_ONCE) {
    const last = [...waiting].at(-1);
    if (!last) return;
    const [id, show] = last;
    waiting.delete(id);
    running++;
    void bytes(`/api/materials/picture?id=${encodeURIComponent(id)}`).then((data) => {
      const url = URL.createObjectURL(new Blob([data]));
      pictures.set(id, url);
      if (pictures.size > KEPT) {
        const [old] = pictures.keys();
        if (old) { URL.revokeObjectURL(pictures.get(old) ?? ''); pictures.delete(old); }
      }
      show(url);
    }, () => undefined).finally(() => { running--; next(); });
  }
}

/** Shows a preset's picture when it is there: at once if it was seen before, and never for a tile that was scrolled away meanwhile. */
export function picture(id: string, show: (url: string) => void): void {
  const had = pictures.get(id);
  if (had) { show(had); return; }
  waiting.set(id, show);
  next();
}

export function noPicture(id: string): void { waiting.delete(id); }
