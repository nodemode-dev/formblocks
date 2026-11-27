export type ClickPort = (id: string, add: boolean) => boolean;

let port: ClickPort | null = null;

export function setClickPort(next: ClickPort | null): void {
  port = next;
}

export function clickPart(id: string, add: boolean): boolean {
  return port?.(id, add) ?? false;
}
