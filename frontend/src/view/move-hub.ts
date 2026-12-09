export interface MoveSession {
  ids: string[];
  move(along: number[]): number[];
  drop(): Promise<void>;
  cancel(): void;
}

export const HANDLE_PLANES: ReadonlyArray<readonly [number, number]> = [[0, 1], [2, 1], [0, 2]];

export const handleAxes = (handle: number): number[] => (handle < 3 ? [handle] : [...(HANDLE_PLANES[handle - 3] ?? [])]);

export interface MovePort {
  begin(handle: number): MoveSession | null;
}

let port: MovePort | null = null;
let on = false;
const watchers = new Set<(on: boolean) => void>();

export function setMovePort(next: MovePort | null): void {
  port = next;
}

export function movePort(): MovePort | null {
  return port;
}

export function setHandles(next: boolean): void {
  on = next;
  for (const fn of watchers) fn(next);
}

export function handlesOn(): boolean {
  return on;
}

export function onHandles(fn: (on: boolean) => void): void {
  watchers.add(fn);
}
