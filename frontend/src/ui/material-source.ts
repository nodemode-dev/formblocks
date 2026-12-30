import { bytes, call } from '../io/api';
import type { SurfaceFacts, SurfaceSource } from '../view/surface';

const DRAW_MS = 600_000;

async function image(path: string, type: string): Promise<ImageBitmap> {
  return createImageBitmap(new Blob([await bytes(path)], { type }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

let drawing: Promise<unknown> = Promise.resolve();
const sizes = new Map<string, number>();

/** Where the view gets its materials from; maps are drawn one after another, as the program that draws them wants the graphics card to itself. */
export const materialSource: SurfaceSource = {
  async facts(id) {
    const found = await call<SurfaceFacts & { size: number }>('GET', `/api/materials/drawn?id=${encodeURIComponent(id)}`);
    sizes.set(id, found.size);
    return found;
  },
  picture: (id) => image(`/api/materials/picture?id=${encodeURIComponent(id)}`, 'image/webp'),
  map: (key, file) => image(`/api/patina/made/${encodeURIComponent(key)}/${encodeURIComponent(file)}`, 'image/png'),
  draw(id) {
    const job = drawing.then(() => call('POST', '/api/patina/render', { id, size: sizes.get(id) ?? 1024 }, DRAW_MS));
    drawing = job.catch(() => undefined);
    return job.then(() => undefined);
  },
};

export const environmentSource = (id: string): Promise<ArrayBuffer> => bytes(`/api/environments/${encodeURIComponent(id)}/light`);
