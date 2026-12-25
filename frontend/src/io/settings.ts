import { api, onStanding, type GridStep, type Settings } from './api';
import { live } from './live';

const CATCH_UP_MS = 150;

export const GRID_STEPS: GridStep[] = ['stud', 'plate', 'quarter', 'fine', 'free'];
export const GRID_LDU: Record<GridStep, { across: number; up: number }> = { stud: { across: 20, up: 8 }, plate: { across: 10, up: 8 }, quarter: { across: 5, up: 4 }, fine: { across: 1, up: 1 }, free: { across: 1, up: 1 } };
export const LIFT_STEPS = ['grid', 'plate', 'half_stud', 'brick'] as const;
const LIFT_LDU: Record<string, number> = { plate: 8, half_stud: 10, brick: 24 };
export const liftLdu = (): number => LIFT_LDU[String(settings.value['lift_step'])] ?? GRID_LDU[settings.value.grid_step].up;
export const roundsTo = (step: GridStep, ldu: number): number => (step === 'free' ? 0.001 : ldu);

const FIRST: Settings = { grid_step: 'stud', snap: true, overlap: false, quality: 'standard', favourite_colours: [] };

export class SettingsStore {
  private now: Settings = FIRST;
  private known = false;
  private asked = 0;
  private taken = 0;
  private readonly listeners = new Set<(s: Settings) => void>();
  private readonly errors = new Set<(err: unknown) => void>();
  private readonly notes = new Set<(text: string) => void>();
  private told = '';

  get value(): Settings { return this.now; }
  get ready(): boolean { return this.known; }

  onChange(fn: (s: Settings) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  onNotice(fn: (text: string) => void): () => void {
    this.notes.add(fn);
    return () => { this.notes.delete(fn); };
  }

  onError(fn: (err: unknown) => void): () => void {
    this.errors.add(fn);
    return () => { this.errors.delete(fn); };
  }

  start(): void {
    live.on('settings', () => { void this.refresh(); });
    live.onState((s) => { if (s === 'open') void this.refresh(); });
    onStanding((s) => {
      if (!s.settings) return;
      const asked = this.asked;
      window.setTimeout(() => { if (this.asked === asked) void this.refresh(); }, CATCH_UP_MS);
    });
    void this.refresh();
  }

  async refresh(): Promise<void> {
    const asked = ++this.asked;
    try {
      const whole = await api.settings();
      if (whole.notice && whole.notice !== this.told) {
        this.told = whole.notice;
        for (const fn of this.notes) fn(whole.notice);
      }
      const answer = whole.settings;
      if (asked > this.taken) this.take(answer, asked);
    } catch (err) {
      for (const fn of this.errors) fn(err);
    }
  }

  async set(change: Partial<Settings>): Promise<boolean> {
    const asked = ++this.asked;
    try {
      const answer = (await api.setSettings(change)).settings;
      if (asked > this.taken) this.take(answer, asked);
      return true;
    } catch (err) {
      for (const fn of this.errors) fn(err);
      return false;
    }
  }

  private take(next: Settings, asked: number): void {
    this.taken = asked;
    const same = this.known && JSON.stringify(next) === JSON.stringify(this.now);
    this.now = next;
    this.known = true;
    if (!same) for (const fn of this.listeners) fn(next);
  }
}

export const settings = new SettingsStore();
