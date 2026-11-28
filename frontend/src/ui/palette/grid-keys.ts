export type GridAction = { move: number } | { choose: true } | { star: true } | { pin: true } | { hide: true } | { search: true } | null;

export function gridAction(event: KeyboardEvent, index: number, count: number, cols: number, rowsInView: number): GridAction {
  if (event.altKey || event.ctrlKey || event.metaKey) return null;
  if (count === 0) return event.key === 'ArrowUp' ? { search: true } : null;
  const at = Math.max(0, Math.min(index, count - 1));
  const clamp = (n: number): number => Math.max(0, Math.min(count - 1, n));
  switch (event.key) {
    case 'ArrowRight': return { move: clamp(at + 1) };
    case 'ArrowLeft': return { move: clamp(at - 1) };
    case 'ArrowDown': return { move: at + cols < count ? at + cols : at };
    case 'ArrowUp': return at - cols >= 0 ? { move: at - cols } : { search: true };
    case 'Home': return { move: 0 };
    case 'End': return { move: count - 1 };
    case 'PageDown': return { move: clamp(at + cols * rowsInView) };
    case 'PageUp': return { move: clamp(at - cols * rowsInView) };
    case 'Enter': return { choose: true };
    case 's': case 'S': return { star: true };
    case 'p': case 'P': return { pin: true };
    case 'h': case 'H': return { hide: true };
    default: return null;
  }
}
