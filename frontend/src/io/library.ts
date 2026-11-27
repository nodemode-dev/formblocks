import { api, type LibraryStatus } from './api';
import { live } from './live';

export interface Progress { stage: string; done: number; total: number | null }

export class LibraryStore {
  private now: LibraryStatus | null = null;
  private progress: Progress | null = null;
  private readonly listeners = new Set<(s: LibraryStatus | null, p: Progress | null) => void>();

  get status(): LibraryStatus | null { return this.now; }
  get running(): Progress | null { return this.progress; }
  get usable(): boolean { return !!this.now?.found; }

  onChange(fn: (s: LibraryStatus | null, p: Progress | null) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  start(): void {
    live.on('library', (m) => {
      const kind = typeof m.stage === 'string' ? m.stage : '';
      if (kind !== 'fetch' && kind !== 'index') {
        this.progress = null;
        void this.refresh();
        return;
      }
      const stage = kind === 'fetch' && typeof m.step === 'string' ? m.step : kind;
      this.progress = { stage, done: typeof m.done === 'number' ? m.done : 0, total: typeof m.total === 'number' ? m.total : null };
      this.emit();
    });
    live.onState((s) => { if (s === 'open') void this.refresh(); });
    void this.refresh();
  }

  async refresh(askServer = false): Promise<void> {
    try {
      this.now = askServer ? await api.libraryAsk() : await api.library();
      const f = this.now.fetch;
      this.progress = f.running ? { stage: f.stage, done: f.done, total: f.total } : null;
      this.emit();
    } catch {
      return;
    }
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.now, this.progress);
  }
}

export const library = new LibraryStore();
