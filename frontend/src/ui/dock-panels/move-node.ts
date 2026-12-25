interface Mover { moveBefore?(node: Node, child: Node | null): void }

export function moveNode(parent: HTMLElement, node: HTMLElement, before: Element | null = null): void {
  if (node.parentElement === parent && node.nextElementSibling === before) return;
  if (!node.isConnected || !parent.isConnected) { parent.insertBefore(node, before); return; }
  const spots: Array<[HTMLElement, number, number]> = [];
  for (const n of [node, ...node.querySelectorAll<HTMLElement>('*')]) if (n.scrollTop || n.scrollLeft) spots.push([n, n.scrollTop, n.scrollLeft]);
  const back = (): void => { for (const [n, top, left] of spots) { if (n.scrollTop !== top) n.scrollTop = top; if (n.scrollLeft !== left) n.scrollLeft = left; } };
  if (spots.length) requestAnimationFrame(() => { back(); requestAnimationFrame(back); });
  const mover = parent as unknown as Mover;
  if (typeof mover.moveBefore === 'function') {
    try { mover.moveBefore(node, before); return; } catch { void 0; }
  }
  const at = document.activeElement;
  const held = at instanceof HTMLElement && node.contains(at) ? at : null;
  const text = held instanceof HTMLInputElement || held instanceof HTMLTextAreaElement ? held : null;
  let range: [number | null, number | null] | null = null;
  try { if (text) range = [text.selectionStart, text.selectionEnd]; } catch { range = null; }
  parent.insertBefore(node, before);
  back();
  if (!held) return;
  held.focus({ preventScroll: true });
  if (text && range && range[0] !== null) try { text.setSelectionRange(range[0], range[1]); } catch { return; }
}

export function orderNodes(parent: HTMLElement, want: HTMLElement[]): void {
  let cur = parent.firstElementChild as HTMLElement | null;
  const step = (): void => { while (cur && !want.includes(cur)) cur = cur.nextElementSibling as HTMLElement | null; };
  want.forEach((node, i) => {
    step();
    if (node === cur) { cur = cur.nextElementSibling as HTMLElement | null; return; }
    const after = cur?.nextElementSibling;
    if (cur && after === node) {
      const late = cur;
      const next = want.slice(want.indexOf(late) + 1).find((n) => n.parentElement === parent && n !== node) ?? null;
      if (want.indexOf(late) > i) moveNode(parent, late, next);
      cur = node.nextElementSibling as HTMLElement | null;
      return;
    }
    moveNode(parent, node, cur);
  });
}
