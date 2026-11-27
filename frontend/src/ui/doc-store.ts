import { api, type ModelDoc, type Placement } from '../io/api';
import { live } from '../io/live';

export interface ModelView { title: string; path: string | null; dirty: boolean; placements: Placement[]; revision: number }
export interface DocChange { doc: ModelView; changed: Set<string>; removed: Set<string> }

function viewOf(next: ModelDoc): ModelView {
  const all = [next.model.main, ...next.model.submodels];
  const editing = all.find((s) => s.name === next.submodel) ?? next.model.main;
  return { title: editing.title || editing.name, path: next.path, dirty: next.dirty, placements: editing.placements, revision: next.revision };
}

function sameSpot(a: Placement, b: Placement): boolean {
  return a.part === b.part && a.colour === b.colour && a.hidden === b.hidden && a.step === b.step && a.position.join() === b.position.join() && a.rotation.join() === b.rotation.join();
}

export class DocStore {
  private current: ModelView = { title: '', path: null, dirty: false, placements: [], revision: -1 };
  private loading = false;
  private again = false;
  private readonly listeners = new Set<(change: DocChange) => void>();
  private readonly failures = new Set<(err: unknown) => void>();

  get doc(): ModelView { return this.current; }

  onChange(fn: (change: DocChange) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  onFailure(fn: (err: unknown) => void): () => void {
    this.failures.add(fn);
    return () => { this.failures.delete(fn); };
  }

  start(): void {
    live.onDoc((e) => { if (e.revision !== this.current.revision) void this.load(); });
    live.onState((s) => { if (s === 'open') void this.load(); });
    void this.load();
  }

  async load(): Promise<void> {
    if (this.loading) { this.again = true; return; }
    this.loading = true;
    try {
      do {
        this.again = false;
        let next: ModelView;
        try {
          next = viewOf(await api.doc());
        } catch (err) {
          for (const fn of this.failures) fn(err);
          return;
        }
        this.apply(next);
      } while (this.again);
    } finally {
      this.loading = false;
    }
  }

  private apply(next: ModelView): void {
    const before = new Map<string, Placement>(this.current.placements.map((p) => [p.id, p]));
    const changed = new Set<string>();
    for (const p of next.placements) {
      const old = before.get(p.id);
      if (!old || !sameSpot(old, p)) changed.add(p.id);
    }
    const removed = new Set<string>();
    const after = new Set(next.placements.map((p) => p.id));
    for (const id of before.keys()) if (!after.has(id)) removed.add(id);
    const reordered = next.placements.some((p, i) => this.current.placements[i]?.id !== p.id);
    if (next.revision === this.current.revision && !changed.size && !removed.size && !reordered) return;
    this.current = { ...next, placements: next.placements.slice() };
    for (const fn of this.listeners) fn({ doc: this.current, changed, removed });
  }
}

export const docStore = new DocStore();
