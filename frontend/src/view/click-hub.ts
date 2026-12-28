import type { PointerRay } from './doc-types';

export type ClickPort = (id: string, add: boolean) => boolean;

let port: ClickPort | null = null;

export function setClickPort(next: ClickPort | null): void {
  port = next;
}

export function clickPart(id: string, add: boolean): boolean {
  const hider = add ? null : hidePort();
  if (hider) {
    hider.hide([id]);
    return true;
  }
  return port?.(id, add) ?? false;
}

export interface PaintPort {
  active(): boolean;
  done(ids: string[]): void;
}

let paint: PaintPort | null = null;

export function setPaintPort(next: PaintPort | null): void {
  paint = next;
}

export function paintPort(): PaintPort | null {
  return paint?.active() ? paint : null;
}

export interface HidePort {
  active(): boolean;
  hide(ids: string[]): void;
}

let hiding: HidePort | null = null;

export function setHidePort(next: HidePort | null): void {
  hiding = next;
}

export function hidePort(): HidePort | null {
  return hiding?.active() ? hiding : null;
}

export interface MenuAt {
  id: string | null;
  /** The frozen part under the pointer, when one stands in front. */
  frozen?: string | null;
  clientX: number;
  clientY: number;
  from: HTMLElement;
}

let menus: ((at: MenuAt) => void) | null = null;

export function setMenuPort(next: ((at: MenuAt) => void) | null): void {
  menus = next;
}

export function openMenuAt(at: MenuAt): boolean {
  if (!menus) return false;
  menus(at);
  return true;
}

const cameraWatchers = new Set<() => void>();

export function onCameraMove(fn: () => void): () => void {
  cameraWatchers.add(fn);
  return () => { cameraWatchers.delete(fn); };
}

export function cameraMoved(): void {
  for (const fn of cameraWatchers) fn();
}

let emptyDouble: (() => void) | null = null;

export function setEmptyDoubleClick(next: (() => void) | null): void {
  emptyDouble = next;
}

export function doubleClickEmpty(): void {
  emptyDouble?.();
}

export interface DropPort {
  type: string;
  place(part: string, ray: PointerRay): void;
}

let drops: DropPort | null = null;

export function setDropPort(next: DropPort | null): void {
  drops = next;
}

export function dropPort(): DropPort | null {
  return drops;
}
