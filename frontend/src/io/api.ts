export interface Placement { id: string; part: string; colour: number; position: number[]; rotation: number[]; matrix: number[]; hidden: boolean; frozen?: boolean; glow?: number; glow_colour?: string; material?: { id: string; size: number; tint?: number; depth?: number } | null; open: boolean; use: boolean; flex?: boolean; submodel: string | null; step: number | null }
export interface StepInfo { number: number; name: string | null; placements: string[]; lines: number }
export interface SubmodelInfo { key: string; name: string; title: string; main: boolean; uses: number; steps: StepInfo[] }
export interface Submodel extends SubmodelInfo { placements: Placement[] }
export interface DocState { selection: string[]; step: number; steps: number; submodel: string; editing: string[]; path: string | null; kind: string | null; dirty: boolean; undo: string | null; redo: string | null; revision: number; tab?: string }
export interface ModelDoc extends DocState { model: { main: Submodel; submodels: Submodel[] } }
export interface DocChanges extends DocState { since: number; reset: boolean; doc?: ModelDoc; added: Placement[]; changed: Placement[]; removed: string[]; submodels: SubmodelInfo[]; removedSubmodels: string[]; order?: string[]; mainKey?: string }
export interface Health { ok: boolean; version?: string }

export type GridStep = 'stud' | 'plate' | 'quarter' | 'fine' | 'free';
export interface Settings { grid_step: GridStep; snap: boolean; overlap: boolean; quality: string; favourite_colours: number[]; [key: string]: unknown }
export interface SettingsAnswer { settings: Settings; defaults: Settings; notice: string }

export interface LibraryFetch { running: boolean; stage: string; done: number; total: number | null; outcome: string; error: string }
export interface LibraryCard { address: string; size: number | null; size_text: string; licence: string; licence_urls: string[]; consent: string; attribution: string }
export interface ShadowCard { address: string; licence: string; what: string; caution: string; consent: string; attribution: string }
export interface OwnParts { folder: string; parts: number; subparts: number; primitives: number }
export type LibraryPlaceName = 'app' | 'documents';
export interface LibraryPlaceJob { running: boolean; to: string; done: number; total: number; skipped: number; outcome: string; error: string }
export interface LibraryPlace { available: boolean; chosen: LibraryPlaceName; in_use: LibraryPlaceName; folder: string; documents: string; access_at_start: boolean; job: LibraryPlaceJob }
export interface ShadowStatus { installed: boolean; folder: string | null; source: string | null; files: number; fetch: LibraryFetch; card: ShadowCard }
export interface LibraryStatus { found: boolean; folder: string | null; update: string; index_ready: boolean; indexing: boolean; parts: number | null; fetch: LibraryFetch; card: LibraryCard; consent: string; attribution: string }

export interface Ray { origin: number[]; dir: number[] }
export interface PlaceQuery { part: string; colour: number; ray: Ray; rotation?: number[] }
export interface Pose { position: number[]; rotation: number[] }
export interface PlacePreview { position: number[] | null; rotation: number[] | null; snapped: boolean; blocked: boolean; ldraw: Pose | null; marks: number[][]; joined: number; on: string | null }

export interface Colour { code: number; name: string; label: string; value: string; edge: string; alpha: number; finish: string; group: string; hue: string; swatch: boolean; favourite: boolean }
export interface ColourTable { update: string; count: number; colours: Colour[] }
export interface PartInfo { number: string; file: string; description: string; category: string; author: string; licence: string; kind: string; moved_to: string }
export interface RunAnswer { ok: boolean; command: string; result: unknown; revision: number; tab?: string; settings?: boolean; undo?: string }
export interface StepAnswer { revision: number; tab?: string; labels: string[]; label: string; dirty: boolean }
/** What an answer to the window's own command says about where the engine stands; order rises with each command sent. */
export interface Standing { revision: number; tab: string; settings: boolean; order: number; command: string; result: unknown }

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, message: string, code = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const TOKEN_STORE = 'formblocks-token';
const TIMEOUT_MS = 30000;
const LONG_MS = 15 * 60000;
let cachedToken = '';

function keptToken(): string {
  try { return sessionStorage.getItem(TOKEN_STORE) ?? ''; } catch { return ''; }
}

function keepToken(value: string): void {
  try { sessionStorage.setItem(TOKEN_STORE, value); } catch { return; }
}

export function token(): string {
  if (cachedToken) return cachedToken;
  const holder = window as unknown as { __FORMBLOCKS_TOKEN?: unknown };
  const given = holder.__FORMBLOCKS_TOKEN;
  delete holder.__FORMBLOCKS_TOKEN;
  if (typeof given === 'string' && given) {
    cachedToken = given;
    return cachedToken;
  }
  const served = document.querySelector<HTMLMetaElement>('meta[name="formblocks-token"]')?.content ?? '';
  if (served) keepToken(served);
  cachedToken = served || keptToken();
  return cachedToken;
}

const CLAIM = /(?:^#|&)claim=([A-Za-z0-9_-]{16,128})(?:&|$)/;

export async function claimKey(): Promise<void> {
  const found = CLAIM.exec(location.hash);
  if (!found) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  try {
    const res = await fetch('/api/window/key', { method: 'POST', headers: { 'X-FormBlocks-Claim': found[1] } });
    if (!res.ok) return;
    const body = (await res.json()) as { key?: unknown };
    if (typeof body.key === 'string' && /^[A-Za-z0-9_-]+$/.test(body.key)) {
      cachedToken = body.key;
      keepToken(body.key);
    }
  } catch {
    return;
  }
}

export function keyHeaders(): Record<string, string> {
  const tok = token();
  return tok ? { 'X-FormBlocks-Token': tok } : {};
}

export function socketUrl(path: string): string {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  const tok = token();
  return `${scheme}://${location.host}${path}${tok ? `${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(tok)}` : ''}`;
}

async function failure(res: Response): Promise<ApiError> {
  let message = res.statusText || `Request failed (${res.status})`;
  let code = '';
  try {
    const data = await res.json() as { detail?: unknown; message?: unknown; code?: unknown };
    const detail = data.detail;
    if (typeof detail === 'string') message = detail;
    else if (detail && typeof detail === 'object') {
      const d = detail as { message?: unknown; code?: unknown };
      if (typeof d.message === 'string') message = d.message;
      if (typeof d.code === 'string') code = d.code;
    } else if (typeof data.message === 'string') message = data.message;
    if (typeof data.code === 'string') code = data.code;
  } catch {
    return new ApiError(res.status, message, code);
  }
  return new ApiError(res.status, message, code);
}

export async function call<T>(method: string, path: string, body?: unknown, wait = TIMEOUT_MS): Promise<T> {
  const headers: Record<string, string> = { ...keyHeaders() };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), wait);
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? null : JSON.stringify(body), signal: ctl.signal });
  } catch (e) {
    throw new ApiError(0, e instanceof DOMException && e.name === 'AbortError' ? 'The engine did not answer in time' : 'The engine is not reachable');
  } finally {
    window.clearTimeout(timer);
  }
  if (!res.ok) throw await failure(res);
  if (res.status === 204) return undefined as T;
  return await res.json() as T;
}

/** Sends a file the person picked as the request's body, for the routes that take one file at a time. */
export async function upload<T>(path: string, file: Blob): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'POST', headers: { ...keyHeaders(), 'Content-Type': 'application/octet-stream' }, body: file });
  } catch {
    throw new ApiError(0, 'The engine is not reachable');
  }
  if (!res.ok) throw await failure(res);
  return await res.json() as T;
}

export async function bytes(path: string): Promise<ArrayBuffer> {
  let res: Response;
  try {
    res = await fetch(path, { headers: keyHeaders() });
  } catch {
    throw new ApiError(0, 'The engine is not reachable');
  }
  if (!res.ok) throw await failure(res);
  return await res.arrayBuffer();
}

const preview = (q: PlaceQuery): Promise<PlacePreview> => call<PlacePreview>('POST', '/api/place/preview', q);

const standings = new Set<(s: Standing) => void>();
let sent = 0;

export function onStanding(fn: (s: Standing) => void): void { standings.add(fn); }

async function changing<T extends { revision: number; tab?: string }>(command: string, path: string, body?: unknown, wait?: number): Promise<T> {
  const order = ++sent;
  const answer = await call<T>('POST', path, body, wait);
  const a = answer as T & { settings?: boolean; result?: unknown };
  const s: Standing = { revision: a.revision, tab: a.tab ?? '', settings: a.settings === true, order, command, result: a.result };
  for (const fn of standings) fn(s);
  return answer;
}

const part = (name: string): string => encodeURIComponent(name.replace(/\.dat$/i, ''));

export const api = {
  health: (): Promise<Health> => call('GET', '/api/health'),
  commands: (): Promise<unknown> => call('GET', '/api/commands'),
  doc: (): Promise<ModelDoc> => call('GET', '/api/doc'),
  changes: (since: number, tab?: string): Promise<DocChanges> => call('GET', `/api/doc/changes?since=${since}${tab ? `&tab=${encodeURIComponent(tab)}` : ''}`),
  run: (name: string, params: Record<string, unknown> = {}): Promise<RunAnswer> => changing(name, '/api/commands/run', { name, params }),
  runLong: (name: string, params: Record<string, unknown> = {}): Promise<RunAnswer> => changing(name, '/api/commands/run', { name, params }, LONG_MS),
  undo: (): Promise<StepAnswer> => changing('edit.undo', '/api/undo'),
  redo: (): Promise<StepAnswer> => changing('edit.redo', '/api/redo'),
  settings: (): Promise<SettingsAnswer> => call('GET', '/api/settings'),
  setSettings: (body: Partial<Settings>): Promise<SettingsAnswer> => call('PUT', '/api/settings', body),
  library: (): Promise<LibraryStatus> => call('GET', '/api/library/status'),
  libraryAsk: (): Promise<LibraryStatus> => call('GET', '/api/library/status?ask_server=true'),
  libraryFetch: (address: string, licence: string): Promise<unknown> => call('POST', '/api/library/fetch', { consent: { address, licence } }),
  libraryCancel: (): Promise<unknown> => call('POST', '/api/library/cancel'),
  libraryUse: (path: string | null): Promise<unknown> => call('POST', '/api/library/use', { path }),
  libraryCheck: (): Promise<{ available: boolean; reason: string }> => call('POST', '/api/library/check_update'),
  shadow: (): Promise<ShadowStatus> => call('GET', '/api/shadow/status'),
  shadowFetch: (address: string, licence: string): Promise<unknown> => call('POST', '/api/shadow/fetch', { consent: { address, licence } }),
  shadowUse: (path: string | null): Promise<ShadowStatus> => call('POST', '/api/shadow/use', { path }),
  shadowRemove: (): Promise<ShadowStatus> => call('POST', '/api/shadow/remove'),
  shadowArchive: (file: Blob): Promise<ShadowStatus> => upload('/api/shadow/archive', file),
  ownParts: (): Promise<OwnParts> => call('GET', '/api/library/own'),
  ownAdd: (name: string, file: Blob): Promise<OwnParts & { added: number }> => upload(`/api/library/own?name=${encodeURIComponent(name)}`, file),
  ownRemove: (): Promise<OwnParts> => call('POST', '/api/library/own/remove'),
  exportPlace: (name: string, folder: boolean): Promise<{ path: string; name: string; folder: string; shown: string }> => call('POST', '/api/exports/place', { name, folder }),
  filesThere: (paths: string[]): Promise<{ there: string[] }> => call('POST', '/api/exports/there', { paths }),
  libraryPlace: (): Promise<LibraryPlace> => call('GET', '/api/library/place'),
  libraryPlaceSet: (place: LibraryPlaceName, access: boolean): Promise<LibraryPlace> => call('POST', '/api/library/place', { place, access }),
  preview,
  colours: (): Promise<ColourTable> => call('GET', '/api/colours'),
  part: (name: string): Promise<PartInfo> => call('GET', `/api/parts/${part(name)}`),
  mesh: (name: string): Promise<ArrayBuffer> => bytes(`/api/parts/${part(name)}/mesh`),
  get: <T = unknown>(path: string): Promise<T> => call<T>('GET', path),
  put: <T = unknown>(path: string, body: unknown): Promise<T> => call<T>('PUT', path, body),
};
