import { bytes, call, upload } from '../io/api';
import type { EnvSource } from '../view/environment';
import type { SurfaceFacts, SurfaceSource } from '../view/surface';
import { coarse } from '../view/touch-hub';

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
  async sharpen(id, pixels, width, height) {
    const made = await upload<{ picture: string; relief: string }>(`/api/materials/sharp?id=${encodeURIComponent(id)}&width=${width}&height=${height}`, new Blob([pixels]));
    const [picture, relief] = await Promise.all([made.picture, made.relief].map((name) => image(`/api/materials/sharp/${encodeURIComponent(name)}`, 'image/png')));
    if (!picture || !relief) throw new Error('The sharp picture did not come.');
    return { picture, relief };
  },
  draw(id) {
    const job = drawing.then(() => call('POST', '/api/patina/render', { id, size: sizes.get(id) ?? 1024 }, DRAW_MS));
    drawing = job.catch(() => undefined);
    return job.then(() => undefined);
  },
};

const SKY_TOUCH = 4096;
const LIGHT = { resizeWidth: 1024, resizeHeight: 512, resizeQuality: 'high' } as const;
let levels: Promise<Map<string, number>> | null = null;

/** The photographed place, read off the main thread; a phone gets its picture at half the size, which is all its screen shows. */
export async function environmentSource(id: string): Promise<EnvSource> {
  levels ??= call<{ environments: Array<{ id: string; level: number }> }>('GET', '/api/environments').then(({ environments }) => new Map(environments.map((e) => [e.id, e.level])));
  levels.catch(() => { levels = null; });
  const at = `/api/environments/${encodeURIComponent(id)}`;
  const [level, sky, gain] = await Promise.all([levels, bytes(`${at}/sky`), bytes(`${at}/gain`)]);
  const picture = new Blob([sky], { type: 'image/webp' });
  const plain = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' } as const;
  const made = await Promise.all([
    createImageBitmap(picture, coarse() ? { ...plain, resizeWidth: SKY_TOUCH, resizeHeight: SKY_TOUCH / 2, resizeQuality: 'high' } : plain),
    createImageBitmap(picture, { ...plain, ...LIGHT }), createImageBitmap(new Blob([gain], { type: 'image/webp' }), plain),
  ]);
  return { sky: made[0], small: made[1], gain: made[2], level: level.get(id) ?? 1 };
}
