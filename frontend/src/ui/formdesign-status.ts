import '../styles/formdesign.css';
import { api } from '../io/api';
import { notice, noticeError } from './notice';
import { FD } from './formdesign-strings';
import { fill } from './strings';

export interface FormDesignStatus {
  found: boolean; how: string | null; path: string | null; version: string | null; running: boolean;
  can_make: boolean; can_open: boolean; reason: 'missing' | 'setting' | 'core' | 'mobile' | null; problem: string | null; last: string | null;
  opening: { state: 'none' | 'waiting' | 'opened' | 'failed'; file: string | null; note: string };
}

let now: FormDesignStatus | null = null;
let asking: Promise<void> | null = null;
const listeners = new Set<() => void>();
const tell = (): void => { for (const fn of listeners) fn(); };

export const formDesign = (): FormDesignStatus | null => now;

export function onFormDesign(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function findFormDesign(): Promise<void> {
  asking ??= api.run('manual.formdesign_status', {})
    .then((a) => { now = a.result as FormDesignStatus; }, () => undefined)
    .then(() => { asking = null; tell(); });
  return asking;
}

export function formDesignLine(): string {
  if (!now) return FD.looking;
  if (now.reason === 'core') return fill(FD.core, { problem: now.problem ?? '' });
  if (now.reason) return FD[now.reason];
  return fill(now.running ? FD.running : FD.installed, { version: now.version ?? '', path: now.path ?? '' });
}

const pause = (ms: number): Promise<void> => new Promise((done) => { window.setTimeout(done, ms); });

export async function openInFormDesign(file?: string): Promise<void> {
  try {
    const answer = (await api.run('manual.open_in_formdesign', file ? { file } : {})).result as { state: string };
    notice(answer.state === 'waiting' ? FD.waiting : FD.opened, answer.state === 'waiting' ? 'info' : 'ok');
    for (let n = 0; answer.state === 'waiting' && n < 50; n++) {
      await pause(2000);
      await findFormDesign();
      const state = now?.opening.state;
      if (state === 'waiting') continue;
      if (state === 'failed') notice(now?.opening.note ?? '', 'error');
      return;
    }
  } catch (err) {
    noticeError(err);
  }
}
