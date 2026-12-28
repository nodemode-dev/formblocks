import { fitFinger, formChanged } from '../view/touch-hub';

export type FormFactor = 'desktop' | 'tablet' | 'phone';

interface Platform { os?: string; form?: string; keyboard?: boolean }
/** What the app around the window offers. Every call is answered once through __formblocksMobileDone with its token:
 * pick calls answer a path or nothing, fileDone and folderDone answer Sent as JSON, access calls answer yes or nothing. */
export interface MobileBridge {
  pickOpen(token: string): void;
  pickSave(token: string, name: string, mime: string): void;
  pickFolder(token: string, name: string): void;
  fileDone(token: string, path: string): void;
  folderDone(token: string, folder: string): void;
  termuxProbe(token: string): void;
  termuxAllow(token: string): void;
  termuxStart(token: string, id: string): void;
  filesAccess(token: string): void;
  filesAllow(token: string): void;
  /** 'yes' keeps the screen on, an empty text lets it go dark again. No answer comes; Android's app has none. */
  keepAwake?(on: string): void;
  /** Android only: which of its own bars are hidden, "status", "navigation" or both, told at once. */
  bars?(): string;
  setBars?(token: string, hidden: string): void;
}
export interface Sent { files?: number; of?: number; name?: string; folder?: string; kept?: boolean }

interface MessagePort { postMessage(message: { method: string; args: string[] }): void }
type Holder = Window & {
  __FORM_PLATFORM__?: Platform;
  FormblocksAndroid?: MobileBridge;
  webkit?: { messageHandlers?: { formblocks?: MessagePort } };
  __formblocksAndroidDone?: (token: string, text: string) => void;
  __formblocksMobileDone?: (token: string, text: string) => void;
  __formblocksOpen?: (paths: string[]) => void;
};

const holder = window as Holder;
const waiting = new Map<string, (text: string) => void>();
let serial = 0;

export const onAndroid = (): boolean => holder.__FORM_PLATFORM__?.os === 'android';
export const onIos = (): boolean => holder.__FORM_PLATFORM__?.os === 'ios';
export const mobile = (): boolean => onAndroid() || onIos();

export function platformName(): string {
  if (onAndroid()) return 'Android';
  if (onIos()) return formFactor() === 'phone' ? 'iPhone' : 'iPad';
  return '';
}

/** The person's folder that exports can always go to, as a file manager on the device shows it. */
export const savesFolder = (): string => (onIos() ? 'FormBlocks' : 'Documents/FormBlocks');

/** desktop with a mouse on a wide window (DeX, Chromebooks), tablet from 600dp, phone below. */
export function formFactor(): FormFactor {
  const form = holder.__FORM_PLATFORM__?.form;
  return form === 'desktop' || form === 'tablet' ? form : 'phone';
}

let posted: MobileBridge | null = null;

function iosBridge(): MobileBridge | null {
  const port = holder.webkit?.messageHandlers?.formblocks;
  if (!port) return null;
  posted ??= new Proxy({} as MobileBridge, {
    get: (_none, method) => (...args: string[]) => port.postMessage({ method: String(method), args }),
  });
  return posted;
}

export function bridge(): MobileBridge | null {
  if (onAndroid()) return holder.FormblocksAndroid ?? null;
  return onIos() ? iosBridge() : null;
}

/** One call to the app's bridge; the answer comes back through __formblocksMobileDone with the same token. */
export function ask(send: (token: string) => void, limit = 600000): Promise<string> {
  const token = `t${++serial}`;
  return new Promise<string>((resolve) => {
    const timer = window.setTimeout(() => {
      waiting.delete(token);
      resolve('');
    }, limit);
    waiting.set(token, (text) => {
      window.clearTimeout(timer);
      resolve(text);
    });
    send(token);
  });
}

const MIME: Record<string, string> = {
  fblk: 'application/x-formblocks', ldr: 'application/x-ldraw', mpd: 'application/x-multi-part-ldraw', dat: 'application/x-ldraw',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', obj: 'model/obj', stl: 'model/stl', '3mf': 'model/3mf', png: 'image/png',
  webm: 'video/webm', mp4: 'video/mp4', csv: 'text/csv', tsv: 'text/tab-separated-values', html: 'text/html', pdf: 'application/pdf', json: 'application/json',
};

export const mimeOf = (name: string): string => MIME[name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''] ?? 'application/octet-stream';

/** Sets up what the app calls into: models handed over by other apps, the bridge's answers, the form factor. */
export function startAndroid(open: (path: string) => void): void {
  if (!mobile()) return;
  const root = document.documentElement;
  const answered = (token: string, text: string): void => {
    const done = waiting.get(token);
    waiting.delete(token);
    done?.(text);
  };
  holder.__formblocksAndroidDone = answered;
  holder.__formblocksMobileDone = answered;
  holder.__formblocksOpen = (paths) => {
    if (Array.isArray(paths)) for (const p of paths) if (typeof p === 'string') open(p);
  };
  window.addEventListener('form-platform', () => {
    const form = formFactor();
    if (root.getAttribute('data-form') === form) return;
    root.setAttribute('data-form', form);
    formChanged();
  });
  fitFinger();
  const gpu = (navigator as Navigator & { gpu?: unknown }).gpu;
  const gl = document.createElement('canvas').getContext('webgl2');
  root.setAttribute('data-render', gpu ? 'webgpu' : gl ? 'webgl2' : 'none');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
}
