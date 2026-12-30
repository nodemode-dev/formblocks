import { noticeError } from '../notice';

export type PrefKey = 'favourite_parts' | 'recent_parts' | 'pinned_parts' | 'hidden_parts' | 'category_order' | 'starred_categories';

const KEYS: PrefKey[] = ['favourite_parts', 'recent_parts', 'pinned_parts', 'hidden_parts', 'category_order', 'starred_categories'];

type Lists = Record<PrefKey, string[]>;

export type ChangeKey = PrefKey | 'favourite_folders' | 'show' | 'undo';

export interface PaletteShow { buttons: boolean; names: boolean }
export type UndoWhat = 'hide' | 'restore' | 'restoreAll' | 'star' | 'unstar';

const SHOW_KEYS = { buttons: 'part_buttons', names: 'part_names' } as const;
const UNDOABLE: PrefKey[] = ['favourite_parts', 'hidden_parts', 'starred_categories'];
const UNDO_MOST = 50;

export interface Folder { id: string; name: string; open: boolean; parts: string[] }

const FOLDERS = 'favourite_folders';

interface Io {
  get(path: string): Promise<any>;
  put(path: string, body: unknown): Promise<any>;
}

const blank = (): Lists => ({ favourite_parts: [], recent_parts: [], pinned_parts: [], hidden_parts: [], category_order: [], starred_categories: [] });
const lower = (s: string): string => s.toLowerCase();
const same = (a: string[], b: string[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const sameFolders = (a: Folder[], b: Folder[]): boolean => a.length === b.length && a.every((f, i) => {
  const g = b[i];
  return !!g && f.id === g.id && f.name === g.name && f.open === g.open && same(f.parts, g.parts);
});
const newId = (): string => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function readFolders(raw: unknown): Folder[] {
  if (!Array.isArray(raw)) return [];
  const out: Folder[] = [];
  for (const f of raw) {
    if (!f || typeof f !== 'object') continue;
    const { id, name, open, parts } = f as Record<string, unknown>;
    if (typeof id !== 'string' || typeof name !== 'string') continue;
    out.push({ id, name, open: open !== false, parts: Array.isArray(parts) ? parts.filter((p): p is string => typeof p === 'string') : [] });
  }
  return out;
}

export class PaletteSettings {
  private lists: Lists = blank();
  private folders: Folder[] = [];
  private readonly listeners = new Set<(changed: Set<ChangeKey>, saved: boolean) => void>();
  private readonly dirty = new Set<PrefKey | typeof FOLDERS>();
  private writing = false;
  private loaded = false;
  private taken: Array<{ lists: Lists; folders: Folder[]; what: UndoWhat; name: string }> = [];
  private show: PaletteShow = { buttons: true, names: true };

  constructor(private readonly io: Io) {}

  shows(): PaletteShow {
    return this.show;
  }

  setShow(key: keyof PaletteShow, on: boolean): void {
    if (this.show[key] === on) return;
    this.show = { ...this.show, [key]: on };
    this.tell(new Set<ChangeKey>(['show']));
    this.io.put('/api/settings', { [SHOW_KEYS[key]]: on }).catch(noticeError);
  }

  /** What Undo would take back: the last hide, restore or favourite made here. */
  undoable(): { what: UndoWhat; name: string } | null {
    return this.taken[this.taken.length - 1] ?? null;
  }

  undo(): { what: UndoWhat; name: string } | null {
    const last = this.taken.pop();
    if (!last) return null;
    this.setFolders(last.folders);
    for (const key of UNDOABLE) this.set(key, last.lists[key]);
    this.tell(new Set<ChangeKey>(['undo']));
    return last;
  }

  private keep(what: UndoWhat, name: string): void {
    this.taken = [...this.taken.slice(1 - UNDO_MOST), { lists: this.lists, folders: this.folders, what, name }];
    this.tell(new Set<ChangeKey>(['undo']));
  }

  on(fn: (changed: Set<ChangeKey>, saved: boolean) => void): () => void {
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
    this.keep(this.has('favourite_parts', name) ? 'unstar' : 'star', name);
    if (this.has('favourite_parts', name)) {
      this.setFolders(this.folders.map((f) => this.dropFrom(f, name)));
      this.set('favourite_parts', this.without('favourite_parts', name));
    } else {
      this.set('favourite_parts', [name, ...this.lists.favourite_parts]);
    }
  }

  folderList(): readonly Folder[] {
    return this.folders;
  }

  folderOf(name: string): Folder | null {
    const n = lower(name);
    return this.folders.find((f) => f.parts.some((p) => lower(p) === n)) ?? null;
  }

  rootFavourites(): string[] {
    const inside = new Set(this.folders.flatMap((f) => f.parts.map(lower)));
    return this.lists.favourite_parts.filter((p) => !inside.has(lower(p)));
  }

  addFolder(name: string, part?: string): string {
    const id = newId();
    const rest = part ? this.folders.map((f) => this.dropFrom(f, part)) : this.folders;
    this.setFolders([...rest, { id, name, open: true, parts: part && this.has('favourite_parts', part) ? [part] : [] }]);
    return id;
  }

  renameFolder(id: string, name: string): void {
    this.setFolders(this.folders.map((f) => (f.id === id ? { ...f, name } : f)));
  }

  deleteFolder(id: string): void {
    this.setFolders(this.folders.filter((f) => f.id !== id));
  }

  setFolderOpen(id: string, open: boolean): void {
    this.setFolders(this.folders.map((f) => (f.id === id ? { ...f, open } : f)));
  }

  moveFolder(id: string, before: string | null): void {
    const moving = this.folders.find((f) => f.id === id);
    if (!moving || id === before) return;
    const rest = this.folders.filter((f) => f.id !== id);
    const at = before === null ? rest.length : rest.findIndex((f) => f.id === before);
    rest.splice(at < 0 ? rest.length : at, 0, moving);
    this.setFolders(rest);
  }

  placePart(name: string, folder: string | null, before: string | null): void {
    if (!this.has('favourite_parts', name) || (before !== null && lower(before) === lower(name))) return;
    const n = lower(name);
    const kept = this.lists.favourite_parts.find((p) => lower(p) === n) ?? name;
    this.setFolders(this.folders.map((f) => {
      const rest = this.dropFrom(f, name);
      if (f.id !== folder) return rest;
      const parts = [...rest.parts];
      const at = before === null ? -1 : parts.findIndex((p) => lower(p) === lower(before));
      parts.splice(at < 0 ? parts.length : at, 0, kept);
      return { ...rest, parts };
    }));
    if (folder === null && before !== null) {
      const parts = this.without('favourite_parts', name);
      const at = parts.findIndex((p) => lower(p) === lower(before));
      parts.splice(at < 0 ? parts.length : at, 0, kept);
      this.set('favourite_parts', parts);
    }
  }

  take(values: Record<string, unknown>): void {
    if (!this.loaded || this.writing || this.dirty.size) return;
    this.adopt(values, false);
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
    this.keep(on ? 'hide' : 'restore', name);
    this.set('hidden_parts', on ? [name, ...this.lists.hidden_parts] : this.without('hidden_parts', name));
  }

  restoreAll(): void {
    if (!this.lists.hidden_parts.length) return;
    this.keep('restoreAll', '');
    this.set('hidden_parts', []);
  }

  toggleCategoryStar(name: string): void {
    this.keep(this.has('starred_categories', name) ? 'unstar' : 'star', name);
    this.set('starred_categories', this.has('starred_categories', name) ? this.without('starred_categories', name) : [...this.lists.starred_categories, name]);
  }

  setCategoryOrder(names: string[]): void {
    this.set('category_order', names);
  }

  private without(key: PrefKey, name: string): string[] {
    const n = lower(name);
    return this.lists[key].filter((v) => lower(v) !== n);
  }

  private dropFrom(f: Folder, name: string): Folder {
    const n = lower(name);
    return f.parts.some((p) => lower(p) === n) ? { ...f, parts: f.parts.filter((p) => lower(p) !== n) } : f;
  }

  private tidy(folders: Folder[], favourites: string[]): Folder[] {
    const starred = new Set(favourites.map(lower));
    const placed = new Set<string>();
    return folders.map((f) => {
      const parts = f.parts.filter((p) => starred.has(lower(p)) && !placed.has(lower(p)));
      for (const p of parts) placed.add(lower(p));
      return same(parts, f.parts) ? f : { ...f, parts };
    });
  }

  private setFolders(value: Folder[]): void {
    if (sameFolders(this.folders, value)) return;
    this.folders = value;
    this.dirty.add(FOLDERS);
    this.tell(new Set<ChangeKey>([FOLDERS]));
    queueMicrotask(() => { void this.flush(); });
  }

  private set(key: PrefKey, value: string[]): void {
    if (same(this.lists[key], value)) return;
    this.lists = { ...this.lists, [key]: value };
    this.dirty.add(key);
    this.tell(new Set([key]));
    queueMicrotask(() => { void this.flush(); });
  }

  private async flush(): Promise<void> {
    if (this.writing || this.dirty.size === 0) return;
    this.writing = true;
    const body: Record<string, unknown> = {};
    for (const key of this.dirty) body[key] = key === FOLDERS ? this.folders : this.lists[key];
    this.dirty.clear();
    try {
      const answer = await this.io.put('/api/settings', body);
      if (this.dirty.size === 0) this.adopt(answer, false);
      this.tell(new Set(Object.keys(body) as ChangeKey[]), true);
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
    const changed = new Set<ChangeKey>();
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
    const folders = this.tidy(readFolders(values[FOLDERS]), next.favourite_parts);
    if (!sameFolders(this.folders, folders)) {
      this.folders = folders;
      changed.add(FOLDERS);
    }
    if (this.taken.length && (changed.has(FOLDERS) || UNDOABLE.some((key) => changed.has(key)))) {
      this.taken = [];
      changed.add('undo');
    }
    const show = { buttons: values[SHOW_KEYS.buttons] !== false, names: values[SHOW_KEYS.names] !== false };
    if (show.buttons !== this.show.buttons || show.names !== this.show.names) {
      this.show = show;
      changed.add('show');
    }
    if (changed.size || first) this.tell(first ? new Set<ChangeKey>([...KEYS, FOLDERS, 'show']) : changed);
  }

  private tell(changed: Set<ChangeKey>, saved = false): void {
    for (const fn of this.listeners) fn(changed, saved);
  }
}
