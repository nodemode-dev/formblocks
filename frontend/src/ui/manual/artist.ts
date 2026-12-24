import { api, bytes } from '../../io/api';
import { live } from '../../io/live';
import type { Preview } from './types';

const KEEP = 500;
const QUIET_MS = 25000;

/** What the window wants laid out and drawn; the lowest rank goes first, and one with the same key replaces the one before. */
export interface Need { key: string; rank: number; params: Record<string, unknown>; got: (p: Preview) => void; failed?: (why: string) => void }

const urls = new Map<string, string>();
const loading = new Map<string, Promise<string | null>>();
const readyWatchers = new Set<(id: string) => void>();

export const pictureUrl = (id: string): string | null => {
  const at = urls.get(id);
  if (at) {
    urls.delete(id);
    urls.set(id, at);
  }
  return at ?? null;
};

export function loadPicture(id: string): Promise<string | null> {
  const have = pictureUrl(id);
  if (have) return Promise.resolve(have);
  let task = loading.get(id);
  if (!task) {
    task = bytes(`/api/manual/picture/${id}`).then(async (data) => {
      const url = URL.createObjectURL(new Blob([data], { type: 'image/png' }));
      const probe = new Image();
      probe.src = url;
      await probe.decode().catch(() => undefined);
      urls.set(id, url);
      for (const [old, at] of urls) {
        if (urls.size <= KEEP) break;
        urls.delete(old);
        URL.revokeObjectURL(at);
      }
      return url;
    }, () => null).finally(() => { loading.delete(id); });
    loading.set(id, task);
  }
  return task;
}

export function onPictureReady(fn: (id: string) => void): void { readyWatchers.add(fn); }

const needs = new Map<string, Need>();
let asking = false;
let drawing: { need: Need; job: number; at: number } | null = null;
let timer = 0;
let on = false;
const over = new Set<number>();
const busyWatchers = new Set<() => void>();

export const drawingRank = (): number | null => (asking || drawing ? drawing?.need.rank ?? 0 : null);
export function onDrawing(fn: () => void): void { busyWatchers.add(fn); }

export function want(need: Need): void {
  needs.set(need.key, need);
  pump();
}

export function forget(key: string): void { needs.delete(key); }

export function forgetAll(): void { needs.clear(); }

export function setDrawing(state: boolean): void {
  if (on === state) return;
  on = state;
  if (on) pump();
  else if (drawing) {
    drawing = null;
    void api.run('manual.preview_cancel', {}).catch(() => undefined);
  }
}

function next(): Need | null {
  let best: Need | null = null;
  for (const n of needs.values()) if (!best || n.rank < best.rank) best = n;
  return best;
}

function pump(): void {
  for (const fn of busyWatchers) fn();
  if (!on || asking) return;
  const need = next();
  if (!need) return;
  if (drawing && drawing.need !== need && need.rank > drawing.need.rank && performance.now() - drawing.at < QUIET_MS) return;
  if (drawing?.need === need) return;
  asking = true;
  window.clearTimeout(timer);
  void api.run('manual.preview', need.params).then((a) => {
    asking = false;
    drawing = null;
    const p = a.result as Preview;
    const last = needs.get(need.key) === need;
    need.got(p);
    if (p.job === null || over.has(p.job) || need.params.draw === false) {
      if (last) needs.delete(need.key);
    } else {
      drawing = { need, job: p.job, at: performance.now() };
      timer = window.setTimeout(() => { if (drawing?.job === p.job) finish(); }, QUIET_MS);
    }
    pump();
  }, (err: unknown) => {
    asking = false;
    drawing = null;
    if (needs.get(need.key) === need) {
      needs.delete(need.key);
      need.failed?.(err instanceof Error ? err.message : String(err));
    }
    pump();
  });
}

function finish(): void {
  if (!drawing) return;
  if (needs.get(drawing.need.key) === drawing.need) needs.delete(drawing.need.key);
  drawing = null;
  pump();
}

live.on('manual', (m) => {
  if (m.making) return;
  for (const id of Array.isArray(m.ready) ? m.ready as string[] : []) for (const fn of readyWatchers) fn(id);
  if (drawing && m.job === drawing.job) drawing.at = performance.now();
  if (!m.finished || typeof m.job !== 'number') return;
  over.add(m.job);
  if (over.size > 50) over.delete(over.values().next().value as number);
  if (drawing?.job === m.job) finish();
});
