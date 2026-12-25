import { api, onStanding, type DocChanges, type DocState, type ModelDoc, type Placement, type Standing, type SubmodelInfo } from '../io/api';
import { live } from '../io/live';

const CATCH_UP_MS = 150;
const RETRY_MS = 300;
const RETRIES = 3;
const STUCK_MS = 2000;

export interface DocChange {
  reset: boolean;
  snapshot: ModelDoc | null;
  changes: DocChanges | null;
  touched: Set<string>;
  removed: Set<string>;
  submodels: boolean;
  before: DocState | null;
}

const EMPTY: DocState = { selection: [], step: 1, steps: 1, submodel: '', editing: [], path: null, kind: null, dirty: false, undo: null, redo: null, revision: -1, tab: '' };

function stateOf(d: DocState): DocState {
  return { selection: d.selection, step: d.step, steps: d.steps, submodel: d.submodel, editing: d.editing, path: d.path, kind: d.kind, dirty: d.dirty, undo: d.undo, redo: d.redo, revision: d.revision, tab: d.tab ?? '' };
}

function infoOf(s: SubmodelInfo): SubmodelInfo {
  return { key: s.key, name: s.name, title: s.title, main: s.main, uses: s.uses, steps: s.steps };
}

export class DocStore {
  private st: DocState = EMPTY;
  private loaded = false;
  private loading = false;
  private again = false;
  private againWhole = false;
  private since = 0;
  private turn = 0;
  private due: Standing | null = null;
  private dueTimer = 0;
  private running: Promise<void> = Promise.resolve();
  readonly placements = new Map<string, Placement>();
  readonly submodels = new Map<string, SubmodelInfo>();
  private order: string[] = [];
  private mainKey = '';
  private readonly listeners = new Set<(change: DocChange) => void>();
  private readonly failures = new Set<(err: unknown) => void>();

  get state(): DocState { return this.st; }
  get ready(): boolean { return this.loaded; }

  onChange(fn: (change: DocChange) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  onFailure(fn: (err: unknown) => void): () => void {
    this.failures.add(fn);
    return () => { this.failures.delete(fn); };
  }

  start(): void {
    live.onDoc((e) => {
      if (e.tab && e.tab !== this.st.tab) void this.load(true);
      else if (e.revision !== this.st.revision) void this.load();
    });
    live.on('tabs', (m) => { if (m.active !== this.st.tab) void this.load(true); });
    live.onState((s) => { if (s === 'open') void this.reload(); });
    onStanding((s) => this.expect(s));
    void this.load(true);
  }

  private behind(s: Standing): boolean {
    return s.tab && s.tab !== this.st.tab ? true : s.revision > this.st.revision;
  }

  private owed(): boolean { return this.due !== null && this.behind(this.due); }

  private expect(s: Standing): void {
    if (this.due && this.due.order > s.order) return;
    this.due = s;
    if (!this.behind(s) || this.dueTimer) return;
    this.dueTimer = window.setTimeout(() => {
      this.dueTimer = 0;
      if (!this.owed() || this.loading) return;
      live.check();
      void this.load();
    }, CATCH_UP_MS);
  }

  private reload(): Promise<void> {
    if (this.loading && performance.now() - this.since > STUCK_MS) {
      this.turn += 1;
      this.loading = false;
    }
    return this.load(true);
  }

  main(): SubmodelInfo | undefined { return this.submodels.get(this.mainKey); }

  allSubmodels(): SubmodelInfo[] {
    return this.order.map((k) => this.submodels.get(k)).filter((s): s is SubmodelInfo => !!s);
  }

  byName(name: string): SubmodelInfo | undefined {
    const fold = (t: string): string => t.trim().replace(/\\/g, '/').toLowerCase();
    const low = fold(name);
    for (const s of this.submodels.values()) if (fold(s.name) === low || fold(s.key) === low) return s;
    return undefined;
  }

  editing(): SubmodelInfo | undefined { return this.byName(this.st.submodel) ?? this.main(); }

  placementsOf(sub: SubmodelInfo | undefined): Placement[] {
    if (!sub) return [];
    const out: Placement[] = [];
    for (const step of sub.steps) for (const id of step.placements) {
      const p = this.placements.get(id);
      if (p) out.push(p);
    }
    return out;
  }

  isSelected(id: string): boolean { return this.st.selection.includes(id); }

  snapshot(): ModelDoc | null {
    const main = this.main();
    if (!main) return null;
    const full = (s: SubmodelInfo) => ({ ...s, placements: this.placementsOf(s) });
    return { ...this.st, model: { main: full(main), submodels: this.allSubmodels().filter((s) => s.key !== this.mainKey).map(full) } };
  }

  load(full = false): Promise<void> {
    if (this.loading) {
      this.again = true;
      if (full) this.againWhole = true;
      return this.running;
    }
    this.running = this.loadNow(full);
    return this.running;
  }

  private async loadNow(full: boolean): Promise<void> {
    const mine = ++this.turn;
    this.loading = true;
    try {
      let whole = full || !this.loaded;
      let failed = 0;
      do {
        if (this.againWhole) whole = true;
        this.again = false;
        this.againWhole = false;
        this.since = performance.now();
        const due = this.due;
        try {
          let doc: ModelDoc | null = null;
          let ch: DocChanges | null = null;
          if (!whole) {
            ch = await api.changes(this.st.revision, this.st.tab || undefined);
            if (ch.reset) doc = ch.doc ?? null;
          }
          if (whole || (ch?.reset && !doc)) doc = await api.doc();
          if (mine !== this.turn) return;
          if (doc) this.reset(doc);
          else if (ch) this.patch(ch);
          if (this.due === due) this.due = null;
          failed = 0;
        } catch (err) {
          if (mine !== this.turn) return;
          const wanted = this.again || this.owed();
          if (!wanted || ++failed > RETRIES) {
            for (const fn of this.failures) fn(err);
            return;
          }
          this.again = true;
          this.againWhole ||= whole;
          await new Promise((r) => window.setTimeout(r, RETRY_MS * failed));
          if (mine !== this.turn) return;
        }
        whole = false;
      } while (this.again || this.owed());
    } finally {
      if (mine === this.turn) this.loading = false;
    }
  }

  private emit(change: DocChange): void {
    for (const fn of this.listeners) {
      try {
        fn(change);
      } catch (err) {
        queueMicrotask(() => { throw err; });
      }
    }
  }

  private reset(doc: ModelDoc): void {
    const before = this.loaded ? this.st : null;
    const removed = new Set(this.placements.keys());
    this.placements.clear();
    this.submodels.clear();
    const all = [doc.model.main, ...doc.model.submodels];
    for (const s of all) {
      this.submodels.set(s.key, infoOf(s));
      for (const p of s.placements) { this.placements.set(p.id, p); removed.delete(p.id); }
    }
    this.order = all.map((s) => s.key);
    this.mainKey = doc.model.main.key;
    this.st = stateOf(doc);
    this.loaded = true;
    this.emit({ reset: true, snapshot: doc, changes: null, touched: new Set(this.placements.keys()), removed, submodels: true, before });
  }

  private patch(ch: DocChanges): void {
    const before = this.st;
    if (ch.revision === before.revision && !ch.added.length && !ch.changed.length && !ch.removed.length) return;
    const touched = new Set<string>();
    const removed = new Set<string>();
    for (const p of [...ch.added, ...ch.changed]) { this.placements.set(p.id, p); touched.add(p.id); }
    for (const id of ch.removed) { this.placements.delete(id); removed.add(id); }
    for (const s of ch.submodels) {
      this.submodels.set(s.key, infoOf(s));
      for (const step of s.steps) for (const id of step.placements) {
        const p = this.placements.get(id);
        if (p && p.step !== step.number) { this.placements.set(id, { ...p, step: step.number }); touched.add(id); }
      }
    }
    for (const name of ch.removedSubmodels) {
      const s = this.byName(name);
      if (s) this.submodels.delete(s.key);
    }
    if (ch.order) this.order = ch.order;
    else {
      for (const k of this.submodels.keys()) if (!this.order.includes(k)) this.order.push(k);
      this.order = this.order.filter((k) => this.submodels.has(k));
    }
    if (ch.mainKey) this.mainKey = ch.mainKey;
    this.st = stateOf(ch);
    this.emit({ reset: false, snapshot: null, changes: ch, touched, removed, submodels: ch.submodels.length > 0 || ch.removedSubmodels.length > 0, before });
  }
}

export const docStore = new DocStore();
