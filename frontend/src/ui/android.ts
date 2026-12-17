export type FormFactor = 'desktop' | 'tablet' | 'phone';

interface Platform { os?: string; form?: string; keyboard?: boolean }
export interface AndroidBridge {
  pickOpen(token: string): void;
  pickSave(token: string, name: string, mime: string): void;
  termuxProbe(token: string): void;
  termuxAllow(token: string): void;
  termuxStart(token: string, id: string): void;
  filesAccess(token: string): void;
  filesAllow(token: string): void;
}

type Holder = Window & {
  __FORM_PLATFORM__?: Platform;
  FormblocksAndroid?: AndroidBridge;
  __formblocksAndroidDone?: (token: string, text: string) => void;
  __formblocksOpen?: (paths: string[]) => void;
};

const holder = window as Holder;
const waiting = new Map<string, (text: string) => void>();
let serial = 0;

export const onAndroid = (): boolean => holder.__FORM_PLATFORM__?.os === 'android';

/** desktop with a mouse on a wide window (DeX, Chromebooks), tablet from 600dp, phone below. */
export function formFactor(): FormFactor {
  const form = holder.__FORM_PLATFORM__?.form;
  return form === 'desktop' || form === 'tablet' ? form : 'phone';
}

export const bridge = (): AndroidBridge | null => (onAndroid() ? holder.FormblocksAndroid ?? null : null);

/** One call to the app's bridge; the answer comes back through __formblocksAndroidDone with the same token. */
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
  webm: 'video/webm', mp4: 'video/mp4', csv: 'text/csv', html: 'text/html', pdf: 'application/pdf', json: 'application/json',
};

export const mimeOf = (name: string): string => MIME[name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''] ?? 'application/octet-stream';

/** Sets up what the Android app calls into: models handed over by other apps, the bridge's answers, the form factor. */
export function startAndroid(open: (path: string) => void): void {
  if (!onAndroid()) return;
  const root = document.documentElement;
  holder.__formblocksAndroidDone = (token, text) => {
    const done = waiting.get(token);
    waiting.delete(token);
    done?.(text);
  };
  holder.__formblocksOpen = (paths) => {
    if (Array.isArray(paths)) for (const p of paths) if (typeof p === 'string') open(p);
  };
  window.addEventListener('form-platform', () => {
    const form = formFactor();
    if (root.getAttribute('data-form') !== form) root.setAttribute('data-form', form);
  });
  const gpu = (navigator as Navigator & { gpu?: unknown }).gpu;
  const gl = document.createElement('canvas').getContext('webgl2');
  root.setAttribute('data-render', gpu ? 'webgpu' : gl ? 'webgl2' : 'none');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
}
