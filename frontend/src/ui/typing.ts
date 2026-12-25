const FIELD = 'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="color"], [type="file"]), textarea, select, [contenteditable="true"]';
const SETTLE_MS = 450;

export const isField = (node: EventTarget | null): node is HTMLElement => node instanceof HTMLElement && node.matches(FIELD);

export function typingIn(within: Node): HTMLElement | null {
  const at = document.activeElement;
  return isField(at) && within.contains(at) ? at : null;
}

export function revealField(within: Node): void {
  typingIn(within)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

const down = new Set<number>();
document.addEventListener('pointerdown', (e) => { down.add(e.pointerId); }, true);
for (const type of ['pointerup', 'pointercancel'] as const) document.addEventListener(type, (e) => { down.delete(e.pointerId); }, true);

export function whenHandsOff(run: () => void): () => void {
  let timer = 0;
  const look = (): void => {
    if (down.size) { timer = window.setTimeout(look, SETTLE_MS); return; }
    run();
  };
  return () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(look, SETTLE_MS);
  };
}
