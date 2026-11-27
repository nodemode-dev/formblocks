export interface MoveSession {
  ids: string[];
  move(along: number): number;
  drop(): Promise<void>;
  cancel(): void;
}

export interface MovePort {
  begin(axis: number): MoveSession | null;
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
