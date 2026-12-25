import { socketUrl } from './api';

export interface DocEvent { type: 'doc'; revision: number; tab?: string }
export type LiveEvent = DocEvent;
export type LinkState = 'idle' | 'connecting' | 'open' | 'closed';

const BACKOFF_MIN = 500;
const BACKOFF_MAX = 10000;
const BEAT_MS = 20000;
const PONG_MS = 3000;
const LATE_MS = 1000;
const OPEN_MS = 6000;

/** Calls fn each time the person comes back to the window: shown again, thawed, focused, or resumed by the phone's app. */
export function onReturn(fn: () => void): () => void {
  const seen = (): void => { if (document.visibilityState === 'visible') fn(); };
  const names = ['pageshow', 'focus', 'online', 'form-resume'];
  document.addEventListener('visibilitychange', seen);
  document.addEventListener('resume', seen);
  for (const n of names) window.addEventListener(n, seen);
  return () => {
    document.removeEventListener('visibilitychange', seen);
    document.removeEventListener('resume', seen);
    for (const n of names) window.removeEventListener(n, seen);
  };
}

export class LiveChannel {
  private socket: WebSocket | null = null;
  private timer: number | undefined;
  private delay = BACKOFF_MIN;
  private wanted = false;
  private link: LinkState = 'idle';
  private beat: number | undefined;
  private probe: number | undefined;
  private opening: number | undefined;
  private asked = 0;
  private unbind: (() => void) | null = null;
  private readonly docListeners = new Set<(e: DocEvent) => void>();
  private readonly watchers = new Set<(s: LinkState) => void>();

  get state(): LinkState { return this.link; }

  connect(): void {
    this.wanted = true;
    this.unbind ??= onReturn(() => this.check());
    this.beat ??= window.setInterval(() => { if (document.visibilityState === 'visible') this.check(); }, BEAT_MS);
    if (this.socket || this.timer !== undefined) return;
    this.open();
  }

  close(): void {
    this.wanted = false;
    window.clearTimeout(this.timer);
    this.timer = undefined;
    window.clearInterval(this.beat);
    this.beat = undefined;
    this.unbind?.();
    this.unbind = null;
    this.forget();
    this.setState('idle');
  }

  /** Asks the engine for an answer over the link now; a link that stays silent is replaced at once. */
  check(): void {
    if (!this.wanted) return;
    const ws = this.socket;
    if (!ws || ws.readyState >= WebSocket.CLOSING) {
      this.renew();
      return;
    }
    if (ws.readyState === WebSocket.OPEN && this.probe === undefined) this.ping(ws);
  }

  private ping(ws: WebSocket): void {
    const n = ++this.asked;
    const sent = performance.now();
    this.probe = window.setTimeout(() => {
      this.probe = undefined;
      if (this.socket !== ws) return;
      if (performance.now() - sent > PONG_MS + LATE_MS) this.ping(ws);
      else this.renew();
    }, PONG_MS);
    try { ws.send(JSON.stringify({ type: 'ping', n })); } catch { this.renew(); }
  }

  private forget(): void {
    window.clearTimeout(this.probe);
    window.clearTimeout(this.opening);
    this.probe = this.opening = undefined;
    const ws = this.socket;
    this.socket = null;
    ws?.close();
  }

  private renew(): void {
    this.forget();
    window.clearTimeout(this.timer);
    this.timer = undefined;
    this.delay = BACKOFF_MIN;
    this.open();
  }

  onDoc(fn: (e: DocEvent) => void): () => void {
    this.docListeners.add(fn);
    return () => { this.docListeners.delete(fn); };
  }

  private readonly typed = new Map<string, Set<(msg: Record<string, unknown>) => void>>();

  on(type: string, fn: (msg: Record<string, unknown>) => void): () => void {
    let set = this.typed.get(type);
    if (!set) { set = new Set(); this.typed.set(type, set); }
    set.add(fn);
    return () => { set.delete(fn); };
  }

  onState(fn: (s: LinkState) => void): () => void {
    this.watchers.add(fn);
    return () => { this.watchers.delete(fn); };
  }

  private setState(s: LinkState): void {
    if (this.link === s) return;
    this.link = s;
    for (const w of this.watchers) w(s);
  }

  private open(): void {
    this.timer = undefined;
    this.setState('connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(socketUrl('/api/live'));
    } catch {
      this.retry();
      return;
    }
    this.socket = ws;
    const lost = (): void => {
      if (this.socket !== ws) return;
      this.forget();
      this.setState('closed');
      this.retry();
    };
    this.opening = window.setTimeout(lost, OPEN_MS);
    ws.addEventListener('open', () => {
      if (this.socket !== ws) return;
      window.clearTimeout(this.opening);
      this.opening = undefined;
      this.delay = BACKOFF_MIN;
      this.setState('open');
    });
    ws.addEventListener('message', (m) => { if (this.socket === ws) this.receive(m.data); });
    ws.addEventListener('close', lost);
    ws.addEventListener('error', lost);
  }

  private retry(): void {
    if (!this.wanted || this.timer !== undefined) return;
    const wait = this.delay + Math.round(Math.random() * this.delay * 0.25);
    this.delay = Math.min(BACKOFF_MAX, this.delay * 2);
    this.timer = window.setTimeout(() => { if (this.wanted) this.open(); else this.timer = undefined; }, wait);
  }

  private receive(data: unknown): void {
    if (typeof data !== 'string') return;
    let msg: unknown;
    try { msg = JSON.parse(data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const m = msg as { type?: unknown; revision?: unknown; tab?: unknown; n?: unknown };
    if (m.type === 'pong') {
      if (m.n === this.asked) { window.clearTimeout(this.probe); this.probe = undefined; }
      return;
    }
    if (typeof m.type === 'string' && m.type !== 'doc') for (const fn of this.typed.get(m.type) ?? []) fn(msg as Record<string, unknown>);
    if (m.type === 'doc' && typeof m.revision === 'number') {
      const e: DocEvent = { type: 'doc', revision: m.revision, ...(typeof m.tab === 'string' ? { tab: m.tab } : {}) };
      for (const fn of this.docListeners) fn(e);
    }
  }
}

export const live = new LiveChannel();
