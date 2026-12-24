import type { CameraRig } from './camera';
import type { Aspect } from './scene-types';

export const SHAPES: Record<Aspect, number | null> = { free: null, '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:3': 4 / 3, page: 210 / 297 };

const FILL = 0.9;

/** `clear` keeps that many px above and below the frame free, for a bar that lies over the view. */
export interface FrameLook { aspect: Aspect; thirds?: boolean; centre?: boolean; clear?: number }

export interface FrameHost {
  canvas: HTMLElement;
  rig: CameraRig;
  size(): { width: number; height: number };
}

/** Draws the edge of the picture a camera takes over the view, dims what falls outside, and widens the view so all of the frame fits. */
export class FrameGuide {
  private readonly root = document.createElement('div');
  private readonly box = document.createElement('div');
  private look: FrameLook | null = null;
  private at: { x: number; y: number; w: number; h: number } | null = null;

  constructor(private readonly host: FrameHost) {
    this.root.className = 'fb-frame';
    this.root.hidden = true;
    this.root.setAttribute('aria-hidden', 'true');
    this.box.className = 'fb-frame-box';
    const thirds = document.createElement('div');
    thirds.className = 'fb-frame-thirds';
    const centre = document.createElement('div');
    centre.className = 'fb-frame-centre';
    this.box.append(thirds, centre);
    this.root.append(this.box);
    host.canvas.append(this.root);
  }

  set(look: FrameLook | null): void {
    this.look = look ? { ...look } : null;
    this.root.hidden = !look;
    this.box.toggleAttribute('data-thirds', look?.thirds === true);
    this.box.toggleAttribute('data-centre', look?.centre === true);
    this.box.toggleAttribute('data-free', !!look && SHAPES[look.aspect] === null);
    this.layout();
  }

  rect(): { x: number; y: number; w: number; h: number } | null {
    return this.at ? { ...this.at } : null;
  }

  layout(): void {
    const { rig, size } = this.host;
    if (!this.look) {
      this.at = null;
      rig.setRoom(1, null);
      return;
    }
    const { width, height } = size();
    const shape = SHAPES[this.look.aspect];
    const free = Math.min(this.look.clear ?? 0, height / 4);
    const h = shape === null ? height : Math.min(height * FILL, height - free * 2, (width * FILL) / shape);
    const w = shape === null ? width : h * shape;
    this.at = { x: (width - w) / 2, y: (height - h) / 2, w, h };
    this.box.style.transform = `translate(${Math.round(this.at.x)}px, ${Math.round(this.at.y)}px)`;
    this.box.style.width = `${Math.round(w)}px`;
    this.box.style.height = `${Math.round(h)}px`;
    rig.setRoom(height / h, shape);
  }

  dispose(): void {
    this.root.remove();
    if (current === this) current = null;
  }
}

let current: FrameGuide | null = null;
const waiting = new Set<(g: FrameGuide) => void>();

export function frameGuide(): FrameGuide | null {
  return current;
}

export function whenFrameGuide(fn: (g: FrameGuide) => void): void {
  if (current) fn(current);
  else waiting.add(fn);
}

export function shareFrameGuide(guide: FrameGuide): void {
  current = guide;
  for (const fn of waiting) fn(guide);
  waiting.clear();
}
