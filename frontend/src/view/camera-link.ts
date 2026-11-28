import type { CameraPose, CameraRig } from './camera';

export type { CameraPose } from './camera';

export interface SettledPose extends CameraPose { aspect: number }

export interface CameraLink {
  pose(): SettledPose;
  place(p: CameraPose, animate: boolean): void;
  onSettle(fn: (p: SettledPose) => void): () => void;
  flush(): SettledPose | null;
  askOnOpen(fn: (path: string | null) => Promise<CameraPose | null>): void;
}

export interface LinkHost {
  rig: CameraRig;
  size(): { width: number; height: number };
  placed(): void;
}

export interface BoundLink extends CameraLink {
  changed(): void;
  hold(): void;
  arm(): void;
  opening(path: string | null): Promise<CameraPose | null>;
  dispose(): void;
}

const SETTLE_MS = 450;
const NEAR = 1e-3;

const close = (a: number[], b: number[], scale: number): boolean => a.every((v, i) => Math.abs(v - (b[i] ?? NaN)) <= NEAR * scale);

function same(a: SettledPose, b: SettledPose | null): boolean {
  if (!b) return false;
  const scale = Math.max(1, Math.hypot(a.position[0]! - a.target[0]!, a.position[1]! - a.target[1]!, a.position[2]! - a.target[2]!));
  return a.orthographic === b.orthographic && Math.abs(a.fov - b.fov) < 1e-3 && Math.abs(a.aspect - b.aspect) < 1e-3
    && close(a.position, b.position, scale) && close(a.target, b.target, scale) && close(a.up, b.up, 1);
}

let current: BoundLink | null = null;
const waiting = new Set<(l: CameraLink) => void>();

export function cameraLink(): CameraLink | null {
  return current;
}

export function whenCameraLink(fn: (l: CameraLink) => void): void {
  if (current) fn(current);
  else waiting.add(fn);
}

export function bindCameraLink(host: LinkHost): BoundLink {
  const listeners = new Set<(p: SettledPose) => void>();
  let last: SettledPose | null = null;
  let timer = 0;
  let armed = false;
  let ask: ((path: string | null) => Promise<CameraPose | null>) | null = null;

  const pose = (): SettledPose => {
    const { width, height } = host.size();
    return { ...host.rig.pose(), aspect: width / Math.max(1, height) };
  };

  const settle = (): SettledPose | null => {
    timer = 0;
    if (host.rig.moving) {
      timer = window.setTimeout(settle, SETTLE_MS);
      return null;
    }
    const now = pose();
    if (same(now, last)) return null;
    last = now;
    for (const fn of listeners) fn(now);
    return now;
  };

  const link: BoundLink = {
    pose,
    place(p, animate) {
      const { width, height } = host.size();
      last = { ...p, aspect: width / Math.max(1, height) };
      host.rig.place(p, animate);
      host.placed();
    },
    onSettle(fn) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    flush() {
      if (!timer) return null;
      window.clearTimeout(timer);
      return settle();
    },
    askOnOpen(fn) {
      ask = fn;
    },
    changed() {
      if (!armed) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, SETTLE_MS);
    },
    hold() {
      armed = false;
      window.clearTimeout(timer);
      timer = 0;
    },
    arm() {
      armed = true;
      link.changed();
    },
    opening(path) {
      return ask ? ask(path).catch(() => null) : Promise.resolve(null);
    },
    dispose() {
      window.clearTimeout(timer);
      listeners.clear();
      if (current === link) current = null;
    },
  };
  current = link;
  for (const fn of waiting) fn(link);
  waiting.clear();
  return link;
}
