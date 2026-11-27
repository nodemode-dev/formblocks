import type { GhostSpec, PointerRay } from './doc-types';

export interface DragHow {
  grab: string;
  copy: boolean;
  extend: boolean;
  press: PointerRay | null;
}

export interface DragGhost extends GhostSpec {
  id: string;
}

export interface DragSession {
  move(ray: PointerRay, free: boolean): void;
  drop(ray: PointerRay, free: boolean): void;
  cancel(): void;
}

export interface DragPort {
  begin(how: DragHow, show: (ghosts: DragGhost[] | null) => void): DragSession | null;
}

let port: DragPort | null = null;
let display: ((ghosts: DragGhost[] | null) => void) | null = null;
let holding = false;

export function setDragPort(next: DragPort | null): void {
  port = next;
}

export function dragPort(): DragPort | null {
  return port;
}

export function setDragDisplay(next: ((ghosts: DragGhost[] | null) => void) | null): void {
  display = next;
}

export function showDragGhosts(ghosts: DragGhost[] | null): void {
  display?.(ghosts);
}

export function setHoldingCopies(on: boolean): void {
  holding = on;
}

export function holdingCopies(): boolean {
  return holding;
}
