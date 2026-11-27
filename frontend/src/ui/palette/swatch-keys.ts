export class SwatchKeys {
  private stop: HTMLElement | null = null;

  constructor(private readonly box: HTMLElement) {
    box.addEventListener('keydown', this.onKey);
    box.addEventListener('focusin', (event) => {
      const sw = (event.target as HTMLElement).closest<HTMLElement>('.cp-swatch');
      if (sw) this.take(sw);
    });
  }

  settle(prefer: HTMLElement | null): void {
    const shown = this.shown();
    const next = prefer && shown.includes(prefer) ? prefer : this.stop && shown.includes(this.stop) ? this.stop : shown[0] ?? null;
    if (next) this.take(next);
  }

  private shown(): HTMLElement[] {
    return Array.from(this.box.querySelectorAll<HTMLElement>('.cp-swatch')).filter((n) => n.offsetParent !== null);
  }

  private take(node: HTMLElement): void {
    if (this.stop === node && node.tabIndex === 0) return;
    if (this.stop && this.stop !== node) this.stop.tabIndex = -1;
    node.tabIndex = 0;
    this.stop = node;
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const from = (event.target as HTMLElement).closest<HTMLElement>('.cp-swatch');
    if (!from) return;
    const shown = this.shown();
    const at = shown.indexOf(from);
    if (at < 0) return;
    let next: HTMLElement | null | undefined = null;
    if (event.key === 'ArrowRight') next = shown[at + 1];
    else if (event.key === 'ArrowLeft') next = shown[at - 1];
    else if (event.key === 'Home') next = shown[0];
    else if (event.key === 'End') next = shown[shown.length - 1];
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') next = this.vertical(shown, from, event.key === 'ArrowDown');
    else return;
    event.preventDefault();
    if (!next) return;
    this.take(next);
    next.focus();
  };

  private vertical(shown: HTMLElement[], from: HTMLElement, down: boolean): HTMLElement | null {
    const a = from.getBoundingClientRect();
    let best: HTMLElement | null = null;
    let bestRow = Infinity;
    let bestDx = Infinity;
    for (const node of shown) {
      const b = node.getBoundingClientRect();
      const dy = down ? b.top - a.top : a.top - b.top;
      if (dy < a.height / 2) continue;
      const dx = Math.abs(b.left - a.left);
      if (dy < bestRow - a.height / 2 || (Math.abs(dy - bestRow) < a.height / 2 && dx < bestDx)) {
        best = node;
        bestRow = dy;
        bestDx = dx;
      }
    }
    return best;
  }
}
