export interface Debounced<A extends unknown[]> {
  (...args: A): void;
  cancel(): void;
  flush(): void;
}

export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number): Debounced<A> {
  let timer = 0;
  let pending: A | null = null;
  const run = (): void => {
    timer = 0;
    const args = pending;
    pending = null;
    if (args) fn(...args);
  };
  const call = ((...args: A): void => {
    pending = args;
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(run, ms);
  }) as Debounced<A>;
  call.cancel = (): void => {
    if (timer) window.clearTimeout(timer);
    timer = 0;
    pending = null;
  };
  call.flush = (): void => {
    if (!timer) return;
    window.clearTimeout(timer);
    run();
  };
  return call;
}

export class Latest {
  private seq = 0;

  begin(): number {
    this.seq += 1;
    return this.seq;
  }

  drop(): void {
    this.seq += 1;
  }

  current(ticket: number): boolean {
    return ticket === this.seq;
  }
}
