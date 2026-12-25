/** Where the timeline would put a clip dropped at this point: its place in the chain, or null outside the clips' row. */
export interface DropTarget { at(x: number, y: number): number | null; mark(index: number | null): void }
let target: DropTarget | null = null;
export function bindDrop(t: DropTarget): void { target = t; }

const SLOP = 6;
const HOLD_MS = 280;

/** Lets a card be dragged to the timeline: at once with a mouse or pen, after a short hold with a finger, so that a list still scrolls. */
export function dragCard(card: HTMLElement, o: { ghost: () => HTMLElement; drop: (index: number) => void }): void {
  let pointer = -1;
  let x = 0;
  let y = 0;
  let timer = 0;
  let ghost: HTMLElement | null = null;
  let over: number | null = null;
  const begin = (): void => {
    ghost = o.ghost();
    ghost.classList.add('an-drag');
    (document.getElementById('overlay-root') ?? document.body).append(ghost);
    card.setPointerCapture(pointer);
    move(x, y);
  };
  const move = (cx: number, cy: number): void => {
    if (!ghost) return;
    ghost.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
    const next = target?.at(cx, cy) ?? null;
    if (next !== over) { over = next; target?.mark(next); }
    ghost.classList.toggle('is-over', over !== null);
  };
  const end = (keep: boolean): void => {
    window.clearTimeout(timer);
    pointer = -1;
    if (!ghost) return;
    ghost.remove();
    ghost = null;
    const at = over;
    over = null;
    target?.mark(null);
    const eat = (e: Event): void => { e.stopImmediatePropagation(); e.preventDefault(); };
    card.addEventListener('click', eat, { capture: true, once: true });
    window.setTimeout(() => card.removeEventListener('click', eat, true), 80);
    if (keep && at !== null) o.drop(at);
  };
  card.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || pointer !== -1) return;
    pointer = e.pointerId;
    x = e.clientX;
    y = e.clientY;
    if (e.pointerType === 'touch') timer = window.setTimeout(begin, HOLD_MS);
  });
  card.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer) return;
    if (ghost) { move(e.clientX, e.clientY); return; }
    if (Math.hypot(e.clientX - x, e.clientY - y) < SLOP) return;
    if (e.pointerType === 'touch') { window.clearTimeout(timer); pointer = -1; return; }
    begin();
    move(e.clientX, e.clientY);
  });
  card.addEventListener('touchmove', (e) => { if (ghost) e.preventDefault(); }, { passive: false });
  card.addEventListener('contextmenu', (e) => { if (ghost) e.preventDefault(); });
  card.addEventListener('pointerup', (e) => { if (e.pointerId === pointer) end(true); });
  card.addEventListener('pointercancel', (e) => { if (e.pointerId === pointer) end(false); });
  card.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ghost) { e.stopPropagation(); end(false); } });
}
