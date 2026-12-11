import { ApiError } from '../io/api';
import { S } from './strings';

export type Tone = 'info' | 'ok' | 'error';
export interface NoticeAction { label: string; run: () => void }
export interface Notice { text: string; tone: Tone; over?: boolean; action?: NoticeAction }

const listeners = new Set<(n: Notice) => void>();

export function onNotice(fn: (n: Notice) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function notice(text: string, tone: Tone = 'info'): void {
  for (const fn of listeners) fn({ text, tone });
}

export function noticeAction(text: string, action: NoticeAction): void {
  for (const fn of listeners) fn({ text, tone: 'info', action });
}

export function noticeOver(text: string): void {
  for (const fn of listeners) fn({ text, tone: 'info', over: true });
}

export function noticeError(err: unknown): void {
  notice(err instanceof ApiError || err instanceof Error ? err.message : S.common.wrong, 'error');
}
