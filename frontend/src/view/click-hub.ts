import type { PointerRay } from './doc-types';

export type ClickPort = (id: string, add: boolean) => boolean;

let port: ClickPort | null = null;

export function setClickPort(next: ClickPort | null): void {
  port = next;
}

export function clickPart(id: string, add: boolean): boolean {
  return port?.(id, add) ?? false;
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
