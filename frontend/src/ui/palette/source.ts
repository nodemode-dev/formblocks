import type { PartDetails } from './part-details';
import { isNoLibrary, readPage, type Hit } from './types';

export type SourceState = 'loading' | 'ready' | 'nolibrary' | 'failed';

export interface Source {
  state(): SourceState;
  total(): number;
  at(index: number): Hit | null;
  ensure(from: number, to: number): void;
  onChange(fn: () => void): void;
  dispose(): void;
}

export interface Query { text: string; category: string; list: '' | 'favourites' | 'recent' | 'hidden'; printed: boolean }

const PAGE = 120;

export function searchPath(query: Query, offset: number, limit: number): string {
  const p = new URLSearchParams({ q: query.text, limit: String(limit), offset: String(offset) });
  if (query.category) p.set('category', query.category);
  if (query.list) p.set('list', query.list);
  if (query.printed) p.set('printed', 'true');
  return `/api/parts/search?${p.toString()}`;
}

abstract class Base implements Source {
  protected status: SourceState = 'loading';
  protected gone = false;
  private listener: (() => void) | null = null;

  state(): SourceState { return this.status; }
  abstract total(): number;
  abstract at(index: number): Hit | null;
  abstract ensure(from: number, to: number): void;

  onChange(fn: () => void): void { this.listener = fn; }

  dispose(): void {
    this.gone = true;
    this.listener = null;
  }

  protected tell(): void {
    if (!this.gone) this.listener?.();
  }
}

export class SearchSource extends Base {
  private count = 0;
  private readonly pages = new Map<number, Hit[]>();
  private readonly asking = new Set<number>();

  constructor(private readonly get: (path: string) => Promise<any>, private readonly query: Query) {
    super();
    this.ensure(0, 1);
  }

  total(): number { return this.count; }

  at(index: number): Hit | null {
    return this.pages.get(Math.floor(index / PAGE))?.[index % PAGE] ?? null;
  }

  ensure(from: number, to: number): void {
    const last = this.status === 'ready' ? Math.min(to, this.count) : Math.max(to, 1);
    for (let page = Math.floor(from / PAGE); page * PAGE < last; page += 1) {
      if (!this.pages.has(page) && !this.asking.has(page)) void this.fetch(page);
    }
  }

  private async fetch(page: number): Promise<void> {
    this.asking.add(page);
    try {
      const answer = readPage(await this.get(searchPath(this.query, page * PAGE, PAGE)));
      if (this.gone) return;
      this.count = answer.total;
      this.pages.set(page, answer.hits);
      this.status = 'ready';
    } catch (err) {
      if (this.gone) return;
      if (this.pages.size === 0) this.status = isNoLibrary(err) ? 'nolibrary' : 'failed';
    } finally {
      this.asking.delete(page);
    }
    this.tell();
  }
}

export class NameSource extends Base {
  private readonly hits = new Map<string, Hit>();

  constructor(private readonly names: readonly string[], private readonly details: PartDetails) {
    super();
    this.status = 'ready';
  }

  total(): number { return this.names.length; }

  at(index: number): Hit | null {
    const name = this.names[index];
    if (name === undefined) return null;
    return this.hits.get(name) ?? { name, description: '', category: '', keywords: [], movedTo: '', missing: false };
  }

  ensure(from: number, to: number): void {
    for (let i = Math.max(0, from); i < Math.min(to, this.names.length); i += 1) {
      const name = this.names[i];
      if (name === undefined || this.hits.has(name)) continue;
      this.hits.set(name, { name, description: '', category: '', keywords: [], movedTo: '', missing: false });
      this.details.read(name).then((info) => {
        if (this.gone) return;
        this.hits.set(name, info
          ? { name, description: info.description, category: info.category, keywords: info.keywords, movedTo: info.follows, missing: false }
          : { name, description: '', category: '', keywords: [], movedTo: '', missing: true });
        this.tell();
      }, () => {
        this.hits.delete(name);
      });
    }
  }
}

export class SectionSource implements Source {
  constructor(private readonly slots: readonly number[], private readonly inner: NameSource) {}

  state(): SourceState { return this.inner.state(); }
  total(): number { return this.slots.length; }

  at(index: number): Hit | null {
    const slot = this.slots[index];
    return slot === undefined || slot < 0 ? null : this.inner.at(slot);
  }

  ensure(from: number, to: number): void {
    let low = Infinity;
    let high = -1;
    for (let i = Math.max(0, from); i < Math.min(to, this.slots.length); i += 1) {
      const slot = this.slots[i] ?? -1;
      if (slot < 0) continue;
      low = Math.min(low, slot);
      high = Math.max(high, slot);
    }
    if (high >= 0) this.inner.ensure(low, high + 1);
  }

  onChange(fn: () => void): void { this.inner.onChange(fn); }
  dispose(): void { this.inner.dispose(); }
}
