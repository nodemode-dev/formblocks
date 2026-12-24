import { bridge } from './android';

const LINGER_MS = 8000;
let held = 0;
let timer = 0;
let on = false;

function tell(next: boolean): void {
  if (on === next) return;
  on = next;
  bridge()?.keepAwake?.(next ? 'yes' : '');
}

/** Keeps the screen on for work that stops when it goes dark, where the app around the window can. The answer ends it. */
export function stayAwake(): () => void {
  held++;
  window.clearTimeout(timer);
  tell(true);
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    if (--held === 0) timer = window.setTimeout(() => tell(false), LINGER_MS);
  };
}

export async function awake<T>(work: () => Promise<T>): Promise<T> {
  const rest = stayAwake();
  try {
    return await work();
  } finally {
    rest();
  }
}
