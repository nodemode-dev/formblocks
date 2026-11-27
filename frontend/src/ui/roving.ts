const KEYS: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

export function settleRoving(items: HTMLElement[], current: HTMLElement | undefined): void {
  const on = current && items.includes(current) ? current : items[0];
  for (const item of items) {
    const want = item === on ? 0 : -1;
    if (item.tabIndex !== want) item.tabIndex = want;
  }
}

export function roving(group: HTMLElement, items: () => HTMLElement[], choose: (item: HTMLElement) => void, vertical = true): void {
  group.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const list = items().filter((n) => !n.hidden && n.offsetParent !== null);
    const at = list.indexOf(e.target as HTMLElement);
    if (at < 0) return;
    const step = KEYS[e.key];
    let next: HTMLElement | undefined;
    if (step !== undefined && (vertical || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) next = list[(at + step + list.length) % list.length];
    else if (e.key === 'Home') next = list[0];
    else if (e.key === 'End') next = list[list.length - 1];
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    choose(next);
    settleRoving(list, next);
    next.focus();
  });
}
