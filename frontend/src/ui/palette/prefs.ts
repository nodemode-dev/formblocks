import { noticeError } from '../notice';

export type PrefKey = 'favourite_parts' | 'recent_parts' | 'pinned_parts' | 'hidden_parts' | 'category_order' | 'starred_categories';

const KEYS: PrefKey[] = ['favourite_parts', 'recent_parts', 'pinned_parts', 'hidden_parts', 'category_order', 'starred_categories'];

type Lists = Record<PrefKey, string[]>;

interface Io {
  get(path: string): Promise<any>;
  put(path: string, body: unknown): Promise<any>;
}

const blank = (): Lists => ({ favourite_parts: [], recent_parts: [], pinned_parts: [], hidden_parts: [], category_order: [], starred_categories: [] });
const lower = (s: string): string => s.toLowerCase();
const same = (a: string[], b: string[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

export class PaletteSettings {
  private lists: Lists = blank();
  private readonly listeners = new Set<(changed: Set<PrefKey>, saved: boolean) => void>();
  private readonly dirty = new Set<PrefKey>();
  private writing = false;
  private loaded = false;

  constructor(private readonly io: Io) {}

  on(fn: (changed: Set<PrefKey>, saved: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  ready(): boolean {
    return this.loaded;
  }

  async load(): Promise<void> {
    const answer = await this.io.get('/api/settings');
    this.loaded = true;
    this.adopt(answer, true);
  }

  list(key: PrefKey): readonly string[] {
    return this.lists[key];
  }

  has(key: PrefKey, name: string): boolean {
    const n = lower(name);
    return this.lists[key].some((v) => lower(v) === n);
  }

  toggleFavourite(name: string): void {
    this.set('favourite_parts', this.has('favourite_parts', name) ? this.without('favourite_parts', name) : [name, ...this.lists.favourite_parts]);
  }

  togglePin(name: string): void {
    this.set('pinned_parts', this.has('pinned_parts', name) ? this.without('pinned_parts', name) : [name, ...this.lists.pinned_parts]);
  }

  recent(): string[] {
    const pinned = this.lists.pinned_parts;
    return [...pinned, ...this.lists.recent_parts.filter((v) => !pinned.some((p) => lower(p) === lower(v)))];
  }

  setHidden(name: string, on: boolean): void {
    if (this.has('hidden_parts', name) === on) return;
    this.set('hidden_parts', on ? [name, ...this.lists.hidden_parts] : this.without('hidden_parts', name));
  }

  restoreAll(): void {
    this.set('hidden_parts', []);
  }

  toggleCategoryStar(name: string): void {
    this.set('starred_categories', this.has('starred_categories', name) ? this.without('starred_categories', name) : [...this.lists.starred_categories, name]);
  }

  setCategoryOrder(names: string[]): void {
    this.set('category_order', names);
  }

  private without(key: PrefKey, name: string): string[] {
    const n = lower(name);
    return this.lists[key].filter((v) => lower(v) !== n);
  }

  private set(key: PrefKey, value: string[]): void {
    if (same(this.lists[key], value)) return;
    this.lists = { ...this.lists, [key]: value };
    this.dirty.add(key);
    this.tell(new Set([key]));
    void this.flush();
  }

  private async flush(): Promise<void> {
    if (this.writing || this.dirty.size === 0) return;
    this.writing = true;
    const body: Partial<Lists> = {};
    for (const key of this.dirty) body[key] = this.lists[key];
    this.dirty.clear();
    try {
      const answer = await this.io.put('/api/settings', body);
      if (this.dirty.size === 0) this.adopt(answer, false);
      this.tell(new Set(Object.keys(body) as PrefKey[]), true);
    } catch (err) {
      noticeError(err);
      try { this.adopt(await this.io.get('/api/settings'), false); } catch { this.dirty.clear(); }
    } finally {
      this.writing = false;
    }
    void this.flush();
  }

  private adopt(answer: any, first: boolean): void {
    const values = answer?.settings ?? answer ?? {};
    const changed = new Set<PrefKey>();
    const next = { ...this.lists };
    for (const key of KEYS) {
      const raw = values[key];
      const list = Array.isArray(raw) ? raw.filter((v: unknown): v is string => typeof v === 'string') : [];
      if (!same(next[key], list)) {
        next[key] = list;
        changed.add(key);
      }
    }
    this.lists = next;
    if (changed.size || first) this.tell(first ? new Set(KEYS) : changed);
  }

  private tell(changed: Set<PrefKey>, saved = false): void {
    for (const fn of this.listeners) fn(changed, saved);
  }
}
