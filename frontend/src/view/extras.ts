import * as THREE from 'three';
import type { SceneStats } from './model-scene';
import { drawPicture, type PictureHost, type PictureSpec } from './picture';

export interface ViewStats extends SceneStats {
  calls: number;
  drawnTriangles: number;
  lines: number;
}

export interface ExtrasHost extends PictureHost {
  size(): { width: number; height: number };
  frame(box: THREE.Box3): void;
}

export interface ViewExtras {
  picture(spec: PictureSpec): Promise<Blob>;
  size(): { width: number; height: number };
  setFade(on: boolean): void;
  setLastStep(step: number | null): void;
  fitTo(ids: string[]): boolean;
  stats(): ViewStats;
  ready(): Promise<void>;
}

let current: ViewExtras | null = null;
const waiting = new Set<(x: ViewExtras) => void>();

export function viewExtras(): ViewExtras | null {
  return current;
}

export function whenExtras(fn: (x: ViewExtras) => void): void {
  if (current) fn(current);
  else waiting.add(fn);
}

export function bindExtras(host: ExtrasHost): ViewExtras {
  const extras: ViewExtras = {
    picture: (spec) => drawPicture(host, spec),
    size: () => host.size(),
    setFade(on) {
      host.model.setFade(on);
      host.redraw();
    },
    setLastStep(step) {
      host.model.setLastStep(step);
      host.redraw();
    },
    fitTo(ids) {
      const box = host.model.visibleBox(new Set(ids));
      if (box.isEmpty()) return false;
      host.frame(box);
      return true;
    },
    stats() {
      const info = host.renderer.info.render;
      return { ...host.model.stats(), calls: info.calls, drawnTriangles: info.triangles, lines: info.lines };
    },
    ready: () => host.model.ready(),
  };
  current = extras;
  for (const fn of waiting) fn(extras);
  waiting.clear();
  return extras;
}
