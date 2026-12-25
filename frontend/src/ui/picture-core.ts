import { ApiError, keyHeaders } from '../io/api';
import { viewExtras } from '../view/extras';
import { SIDE_MAX, SIDE_MIN, type PictureSpec } from '../view/picture';

export { SIDE_MAX, SIDE_MIN };
export type { PictureSpec };

export interface Written { written: string; width: number; height: number; bytes: number }

export function viewSize(scale: number): { width: number; height: number } {
  const size = viewExtras()?.size() ?? { width: 1280, height: 720 };
  const fit = (n: number): number => Math.max(SIDE_MIN, Math.min(SIDE_MAX, Math.round(n * scale)));
  return { width: fit(size.width), height: fit(size.height) };
}

export interface PictureEye { pose: NonNullable<PictureSpec['pose']>; ratio: number | null }

let eye: () => PictureEye | null = () => null;

/** The camera of the model the view looks through, if any: pictures are then taken from it, in its shape. */
export function setPictureEye(fn: () => PictureEye | null): void { eye = fn; }
export const pictureEye = (): PictureEye | null => eye();

export function inShape(size: { width: number; height: number }): { width: number; height: number } {
  const ratio = eye()?.ratio;
  if (!ratio) return size;
  const short = Math.min(size.width, size.height, Math.floor(SIDE_MAX / Math.max(ratio, 1 / ratio)));
  return ratio >= 1 ? { width: Math.round(short * ratio), height: short } : { width: short, height: Math.round(short / ratio) };
}

export function drawn(spec: PictureSpec): Promise<Blob> {
  const extras = viewExtras();
  if (!extras) return Promise.reject(new Error('The 3D view is not open in this window.'));
  return extras.picture(spec);
}

async function send(path: string, body: Blob | null): Promise<Response> {
  try {
    return await fetch(path, { method: 'POST', headers: keyHeaders(), body });
  } catch {
    throw new ApiError(0, 'The engine is not reachable');
  }
}

async function reason(res: Response): Promise<string> {
  try {
    const data = await res.json() as { detail?: unknown };
    if (typeof data.detail === 'string') return data.detail;
  } catch {
    return res.statusText || `The engine answered ${res.status}`;
  }
  return res.statusText || `The engine answered ${res.status}`;
}

export async function writePicture(blob: Blob, path: string): Promise<Written> {
  const res = await send(`/api/picture/file?path=${encodeURIComponent(path)}`, blob);
  if (!res.ok) throw new ApiError(res.status, await reason(res));
  return await res.json() as Written;
}

export async function writeVideo(blob: Blob, path: string): Promise<{ written: string; bytes: number }> {
  const res = await send(`/api/picture/video?path=${encodeURIComponent(path)}`, blob);
  if (!res.ok) throw new ApiError(res.status, await reason(res));
  return await res.json() as { written: string; bytes: number };
}

export async function answerInfo(id: string, info: Record<string, unknown> | null, error: string | null): Promise<void> {
  const query = error ? `?error=${encodeURIComponent(error.slice(0, 400))}` : '';
  await send(`/api/picture/info/${encodeURIComponent(id)}${query}`, info ? new Blob([JSON.stringify(info)], { type: 'application/json' }) : null);
}

export async function answerPicture(id: string, blob: Blob | null, error: string | null): Promise<void> {
  const query = error ? `?error=${encodeURIComponent(error.slice(0, 400))}` : '';
  await send(`/api/picture/answer/${encodeURIComponent(id)}${query}`, blob);
}
