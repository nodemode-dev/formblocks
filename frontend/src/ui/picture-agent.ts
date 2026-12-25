import { live } from '../io/live';
import type { ViewName } from '../view/doc-types';
import { awake } from './awake';
import { docStore } from './doc-store';
import { viewExtras } from '../view/extras';
import { END_HOLD, PLAY_KINDS, type PlayKind } from '../view/play';
import { sequenceMaker, type Sequence } from '../view/sequence';
import { answerInfo, answerPicture, drawn, viewSize, type PictureSpec } from './picture-core';
import { renderForAgent } from './render-image';
import { thumbnail } from './side-panel';

const CATCH_UP_MS = 10000;
const PART_PX = 256;
const PART_LEAST = 16;
const VIEWS: Record<string, ViewName | 'current'> = { current: 'current', corner: 'iso', 'back-corner': 'isoBack', front: 'front', back: 'back', left: 'left', right: 'right', top: 'top', bottom: 'bottom' };

interface AskedPlay { kind: string; at: number; speed?: number; hold?: number; length?: number | null; sequence?: Sequence }

interface Asked {
  width: number | null;
  height: number | null;
  scale: number;
  background: PictureSpec['background'];
  ground: boolean;
  view: string;
  fade: boolean | null;
  alone?: boolean | null;
  see?: string[] | null;
  step: number | 'all' | 'shown';
  revision: number;
  pose?: PictureSpec['pose'];
  part?: string | null;
  colour?: number | null;
  trim?: boolean;
  play?: AskedPlay | null;
  info?: boolean;
  manual?: PictureSpec['manual'];
  render?: { samples: number } | null;
}

function playKind(kind: string): PlayKind {
  if (!(PLAY_KINDS as readonly string[]).includes(kind)) throw new Error(`There is no Play Build kind called ${kind}.`);
  return kind as PlayKind;
}

async function servePlay(id: string, asked: Asked, play: AskedPlay): Promise<void> {
  const extras = viewExtras();
  if (!extras) throw new Error('The 3D view is not open in this window.');
  const { sequence } = play;
  const kind = sequence ? sequenceMaker(sequence) : playKind(play.kind);
  const timing = { speed: play.speed ?? 1, hold: play.hold ?? sequence?.animation.endHold ?? END_HOLD, length: play.length ?? null, key: sequence ? JSON.stringify(sequence) : undefined };
  await caughtUp(asked.revision);
  await extras.ready();
  if (asked.info) {
    await answerInfo(id, extras.player.info(kind, timing), null);
    return;
  }
  const blob = await extras.playFrame({ ...specOf(asked), play: { kind, at: play.at, ...timing } });
  await answerPicture(id, blob, null);
}

function caughtUp(revision: number): Promise<void> {
  if (docStore.state.revision >= revision) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = docStore.onChange(() => {
      if (docStore.state.revision < revision) return;
      stop();
      window.clearTimeout(timer);
      resolve();
    });
    const timer = window.setTimeout(() => { stop(); resolve(); }, CATCH_UP_MS);
  });
}

async function trimmed(blob: Blob): Promise<Blob> {
  const picture = await createImageBitmap(blob);
  const { width, height } = picture;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return blob;
  context.drawImage(picture, 0, 0);
  const data = context.getImageData(0, 0, width, height).data;
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) < 8) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < left) return blob;
  const w = Math.max(PART_LEAST, right - left + 1);
  const h = Math.max(PART_LEAST, bottom - top + 1);
  canvas.width = w;
  canvas.height = h;
  context.drawImage(picture, left, top, right - left + 1, bottom - top + 1, Math.round((w - (right - left + 1)) / 2), Math.round((h - (bottom - top + 1)) / 2), right - left + 1, bottom - top + 1);
  picture.close();
  return await new Promise((resolve) => canvas.toBlob((made) => resolve(made ?? blob), 'image/png'));
}

function specOf(a: Asked): PictureSpec {
  const size = a.width && a.height ? { width: a.width, height: a.height } : viewSize(a.scale || 1);
  return { ...size, background: a.background, ground: a.ground, step: a.step, fade: a.fade, alone: a.alone ?? null, see: a.see ?? null, view: VIEWS[a.view] ?? 'current', pose: a.pose ?? null, manual: a.manual ?? null };
}

async function serve(id: string, asked: Asked): Promise<void> {
  try {
    if (asked.play) {
      await servePlay(id, asked, asked.play);
      return;
    }
    if (asked.part) {
      const url = await thumbnail(asked.part, asked.colour ?? 16, asked.width ?? PART_PX);
      const blob = await (await fetch(url)).blob();
      await answerPicture(id, asked.trim ? await trimmed(blob) : blob, null);
      return;
    }
    await caughtUp(asked.revision);
    const blob = asked.render ? await renderForAgent(specOf(asked), asked.render.samples) : await drawn(specOf(asked));
    await answerPicture(id, blob, null);
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    if (asked.info) await answerInfo(id, null, why).catch(() => undefined);
    else await answerPicture(id, null, why).catch(() => undefined);
  }
}

live.on('picture', (m) => {
  const id = typeof m.id === 'string' ? m.id : '';
  const spec = m.spec && typeof m.spec === 'object' ? m.spec as Asked : null;
  if (id && spec) void awake(() => serve(id, spec));
});
