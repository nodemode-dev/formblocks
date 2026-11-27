export interface Placement { id: string; part: string; colour: number; position: number[]; rotation: number[]; hidden: boolean; open: boolean; use: boolean; submodel: string | null; step: number | null }
export interface StepInfo { number: number; name: string | null; placements: string[]; lines: number }
export interface SubmodelInfo { key: string; name: string; title: string; main: boolean; uses: number; steps: StepInfo[] }
export interface Submodel extends SubmodelInfo { placements: Placement[] }
export interface DocState { selection: string[]; step: number; steps: number; submodel: string; editing: string[]; path: string | null; kind: string | null; dirty: boolean; undo: string | null; redo: string | null; revision: number }
export interface ModelDoc extends DocState { model: { main: Submodel; submodels: Submodel[] } }
export interface DocChanges extends DocState { since: number; reset: boolean; doc?: ModelDoc; added: Placement[]; changed: Placement[]; removed: string[]; submodels: SubmodelInfo[]; removedSubmodels: string[]; order?: string[]; mainKey?: string }
export interface Health { ok: boolean; version?: string }

export type GridStep = 'stud' | 'plate' | 'fine';
export interface Settings { grid_step: GridStep; snap: boolean; overlap: boolean; quality: string; favourite_colours: number[]; [key: string]: unknown }
export interface SettingsAnswer { settings: Settings; defaults: Settings; notice: string }

export interface LibraryFetch { running: boolean; stage: string; done: number; total: number | null; outcome: string; error: string }
export interface LibraryCard { address: string; size: number | null; size_text: string; licence: string; licence_urls: string[]; consent: string; attribution: string }
export interface LibraryStatus { found: boolean; folder: string | null; update: string; index_ready: boolean; indexing: boolean; parts: number | null; fetch: LibraryFetch; card: LibraryCard; consent: string; attribution: string }

export interface Ray { origin: number[]; dir: number[] }
export interface PlaceQuery { part: string; colour: number; ray: Ray; rotation?: number[] }
export interface PlacePreview { position: number[]; rotation: number[]; snapped: boolean; blocked: boolean; marks?: number[][] }

export interface Colour { code: number; name: string; label: string; value: string; edge: string; alpha: number; finish: string; group: string; hue: string; swatch: boolean; favourite: boolean }
export interface ColourTable { update: string; count: number; colours: Colour[] }
export interface PartInfo { number: string; file: string; description: string; category: string; author: string; licence: string; kind: string; moved_to: string }
export interface RunAnswer { ok: boolean; command: string; result: unknown; revision: number; undo?: string }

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

export async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { ...keyHeaders() };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), TIMEOUT_MS);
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

let previewRoute = true;

async function preview(q: PlaceQuery): Promise<PlacePreview> {
  if (previewRoute) {
    try {
      return await call<PlacePreview>('POST', '/api/place/preview', q);
    } catch (err) {
      if (!(err instanceof ApiError) || (err.status !== 404 && err.status !== 405)) throw err;
      previewRoute = false;
    }
  }
  const [ox = 0, oy = 0, oz = 0] = q.ray.origin;
  const [dx = 0, dy = 0, dz = 0] = q.ray.dir;
  const params: Record<string, unknown> = { part: q.part, origin: [ox, -oy, -oz], direction: [dx, -dy, -dz] };
  if (q.rotation) params.rotation = q.rotation;
  const answer = await call<RunAnswer>('POST', '/api/commands/run', { name: 'part.fit', params });
  const r = answer.result as { position: number[]; rotation: number[]; seated: boolean; blocked: boolean; marks?: number[][] };
  return { position: r.position, rotation: r.rotation, snapped: r.seated, blocked: r.blocked, ...(r.marks ? { marks: r.marks } : {}) };
}

const part = (name: string): string => encodeURIComponent(name.replace(/\.dat$/i, ''));

export const api = {
  health: (): Promise<Health> => call('GET', '/api/health'),
  commands: (): Promise<unknown> => call('GET', '/api/commands'),
  doc: (): Promise<ModelDoc> => call('GET', '/api/doc'),
  changes: (since: number): Promise<DocChanges> => call('GET', `/api/doc/changes?since=${since}`),
  run: (name: string, params: Record<string, unknown> = {}): Promise<RunAnswer> => call('POST', '/api/commands/run', { name, params }),
  undo: (): Promise<unknown> => call('POST', '/api/undo'),
  redo: (): Promise<unknown> => call('POST', '/api/redo'),
  settings: (): Promise<SettingsAnswer> => call('GET', '/api/settings'),
  setSettings: (body: Partial<Settings>): Promise<SettingsAnswer> => call('PUT', '/api/settings', body),
  library: (): Promise<LibraryStatus> => call('GET', '/api/library/status'),
  libraryAsk: (): Promise<LibraryStatus> => call('GET', '/api/library/status?ask_server=true'),
  libraryFetch: (address: string, licence: string): Promise<unknown> => call('POST', '/api/library/fetch', { consent: { address, licence } }),
  libraryCancel: (): Promise<unknown> => call('POST', '/api/library/cancel'),
  libraryUse: (path: string | null): Promise<unknown> => call('POST', '/api/library/use', { path }),
  preview,
  colours: (): Promise<ColourTable> => call('GET', '/api/colours'),
  part: (name: string): Promise<PartInfo> => call('GET', `/api/parts/${part(name)}`),
  mesh: (name: string): Promise<ArrayBuffer> => bytes(`/api/parts/${part(name)}/mesh`),
  get: <T = unknown>(path: string): Promise<T> => call<T>('GET', path),
  put: <T = unknown>(path: string, body: unknown): Promise<T> => call<T>('PUT', path, body),
};
