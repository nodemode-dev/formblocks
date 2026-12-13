import { live } from '../io/live';
import type { ViewName } from '../view/doc-types';
import { docStore } from './doc-store';
import { answerPicture, drawn, viewSize, type PictureSpec } from './picture-core';
import { thumbnail } from './side-panel';

const CATCH_UP_MS = 10000;
const PART_PX = 256;
const VIEWS: Record<string, ViewName | 'current'> = { current: 'current', corner: 'iso', front: 'front', back: 'back', left: 'left', right: 'right', top: 'top', bottom: 'bottom' };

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

function specOf(a: Asked): PictureSpec {
  const size = a.width && a.height ? { width: a.width, height: a.height } : viewSize(a.scale || 1);
  return { ...size, background: a.background, ground: a.ground, step: a.step, fade: a.fade, alone: a.alone ?? null, see: a.see ?? null, view: VIEWS[a.view] ?? 'current', pose: a.pose ?? null };
}

async function serve(id: string, asked: Asked): Promise<void> {
  try {
    if (asked.part) {
      const url = await thumbnail(asked.part, asked.colour ?? 16, asked.width ?? PART_PX);
      await answerPicture(id, await (await fetch(url)).blob(), null);
      return;
    }
    await caughtUp(asked.revision);
    const blob = await drawn(specOf(asked));
    await answerPicture(id, blob, null);
  } catch (err) {
    await answerPicture(id, null, err instanceof Error ? err.message : String(err)).catch(() => undefined);
  }
}

live.on('picture', (m) => {
  const id = typeof m.id === 'string' ? m.id : '';
  const spec = m.spec && typeof m.spec === 'object' ? m.spec as Asked : null;
  if (id && spec) void serve(id, spec);
});
