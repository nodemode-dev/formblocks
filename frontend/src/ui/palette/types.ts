export interface PartsDeps {
  get(path: string): Promise<any>;
  put(path: string, body: unknown): Promise<any>;
  thumbnail(part: string, colour: number, px: number): Promise<string>;
  onChoose(part: string): void;
  build?: { names(): string[]; onChange(fn: () => void): void };
  favourites?: { exportFile(): void; importFile(): void };
  onSettings?(fn: (values: Record<string, unknown>) => void): void;
  onCarry?(part: string, from: HTMLElement, own?: CarryZone): boolean;
}

export interface CarryZone { node: HTMLElement; over(at: Element | null, part: string): boolean; drop(at: Element | null, part: string): void }

export interface PartsPalette{ refresh(): void; focusSearch(): void; dispose(): void }

export interface ColourDeps {
  get(path: string): Promise<any>;
  onChoose(code: number): void;
  onStar(code: number): void;
  favourites?: { exportFile(): void; importFile(): void };
}

export interface ColourPalette { setCurrent(code: number): void; setUsed(codes: number[]): void; setFavourites(codes: number[]): void; dispose(): void }

export interface Hit { name: string; description: string; category: string; keywords: string[]; movedTo: string; missing: boolean }

export interface SearchPage { total: number; offset: number; hits: Hit[] }

export interface Category { name: string; count: number; starred: boolean; sample: string }

export interface PartInfo { name: string; description: string; category: string; keywords: string[]; author: string; licence: string; follows: string }

export interface Colour { code: number; name: string; label: string; value: string; edge: string; alpha: number; finish: string; group: string; hue: string; favourite: boolean }

export interface LibraryState { found: boolean; ready: boolean; indexing: boolean; parts: number | null }

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const words = (v: unknown): string[] => (Array.isArray(v) ? v.filter((w): w is string => typeof w === 'string') : []);

export function readHit(raw: any): Hit | null {
  const name = text(raw?.name);
  if (!name) return null;
  return { name, description: text(raw.description), category: text(raw.category), keywords: words(raw.keywords), movedTo: text(raw.moved_to), missing: false };
}

export function readPage(raw: any): SearchPage {
  const hits = Array.isArray(raw?.hits) ? raw.hits.map(readHit).filter((h: Hit | null): h is Hit => h !== null) : [];
  return { total: num(raw?.total, hits.length), offset: num(raw?.offset), hits };
}

export function readCategories(raw: any): Category[] {
  const list = Array.isArray(raw?.categories) ? raw.categories : [];
  return list
    .map((c: any): Category => ({ name: text(c?.name), count: num(c?.count), starred: c?.starred === true, sample: text(c?.sample) }))
    .filter((c: Category) => c.name !== '');
}

export function readInfo(raw: any): PartInfo {
  return {
    name: text(raw?.name) || text(raw?.number),
    description: text(raw?.description).split(/\s+/).filter(Boolean).join(' '),
    category: text(raw?.category),
    keywords: words(raw?.keywords),
    author: text(raw?.author),
    licence: text(raw?.licence),
    follows: text(raw?.follows),
  };
}

export function readColours(raw: any): Colour[] {
  const list = Array.isArray(raw?.colours) ? raw.colours : [];
  return list
    .filter((c: any) => typeof c?.code === 'number' && c.swatch !== false)
    .map((c: any): Colour => ({
      code: c.code,
      name: text(c.name),
      label: text(c.label) || text(c.name).replace(/_/g, ' '),
      value: text(c.value),
      edge: text(c.edge),
      alpha: num(c.alpha, 255),
      finish: text(c.finish),
      group: text(c.group) || 'solid',
      hue: text(c.hue),
      favourite: c.favourite === true,
    }));
}

export function readLibrary(raw: any): LibraryState {
  return {
    found: raw?.found === true,
    ready: raw?.index_ready === true,
    indexing: raw?.indexing === true,
    parts: typeof raw?.parts === 'number' ? raw.parts : null,
  };
}

export function isNoLibrary(err: unknown): boolean {
  return (err as { status?: unknown } | null)?.status === 409;
}

export function isNotFound(err: unknown): boolean {
  return (err as { status?: unknown } | null)?.status === 404;
}
