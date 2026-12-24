import { el } from '../dom';
import type { CameraSource } from '../../view/anim-types';

export interface AnimateHosts {
  /** The camera path section in the right panel: append one `panelSection` (or more) here. */
  paths: HTMLElement;
}

const paths = el('<div class="an-paths" data-part="paths"></div>');
const own: AnimateHosts = { paths };

/** Exists from module load, before the workspace is first shown; what is appended here appears with the panel. */
export const animateHosts = (): AnimateHosts => own;

type AddCamera = (source: CameraSource, length?: number) => void;
let add: AddCamera | null = null;
let playhead: () => number = () => 0;
const heads = new Set<(seconds: number) => void>();
const chosen = new Set<(path: string | null) => void>();

/** Puts a camera move with this source into the open animation, at the playhead. */
export const addCameraMove: AddCamera = (source, length) => add?.(source, length);
/** The playhead in seconds of the open animation, and a watcher for it. */
export const playheadAt = (): number => playhead();
export function onPlayhead(fn: (seconds: number) => void): () => void { heads.add(fn); return () => { heads.delete(fn); }; }
/** Fires with the path's id when a camera move that flies it is chosen on the timeline, and with null when it is not. */
export function onPathChosen(fn: (path: string | null) => void): () => void { chosen.add(fn); return () => { chosen.delete(fn); }; }

export function bindHosts(o: { add: AddCamera; playhead: () => number }): void { add = o.add; playhead = o.playhead; }
export function tellPlayhead(seconds: number): void { for (const fn of heads) fn(seconds); }
export function tellPath(id: string | null): void { for (const fn of chosen) fn(id); }
