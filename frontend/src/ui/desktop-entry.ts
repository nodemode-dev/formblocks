import { desktopCall } from '../io/dialog';
import { notice, noticeAction } from './notice';
import { onShellMounted } from './shell';
import { S } from './strings';

export interface EntryStatus { outcome: string; appimage: boolean; enabled: boolean; path: string }

const T = S.desktopEntry;
let known: Promise<EntryStatus | null> | null = null;
let now: EntryStatus | null = null;

export const entryNow = (): EntryStatus | null => now;

export function entryStatus(): Promise<EntryStatus | null> {
  known ??= desktopCall<EntryStatus>('desktop_entry_status').then((s) => { now = s; return s; });
  return known;
}

export async function setEntry(on: boolean): Promise<boolean> {
  const done = await desktopCall<string>('desktop_entry_set', { on });
  known = null;
  await entryStatus();
  return done !== null;
}

onShellMounted(() => {
  void entryStatus().then((s) => {
    if (s?.outcome !== 'added') return;
    noticeAction(T.added, {
      label: T.remove,
      run: () => { void setEntry(false).then((ok) => notice(ok ? T.removed : T.failed, ok ? 'ok' : 'error')); },
    });
  });
});
