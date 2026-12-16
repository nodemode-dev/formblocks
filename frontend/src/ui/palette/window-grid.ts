import './window-grid.css';

export interface Box { minWidth: number; height: number; gap: number }

export interface GridHooks {
  key(index: number): string;
  create(): HTMLElement;
  fill(node: HTMLElement, index: number): void;
  release(node: HTMLElement): void;
  range(from: number, to: number): void;
  createHead?(): HTMLElement;
}

interface Spot { x: number; y: number; w: number; h: number }

const OVERSCAN_ROWS = 2;

export class WindowGrid {
  private count = 0;
  private box: Box = { minWidth: 1, height: 1, gap: 0 };
  private cols = 1;
  private tileWidth = 1;
  private width = 0;
  private viewHeight = 0;
  private frame = 0;
  private readonly live = new Map<string, HTMLElement>();
  private readonly spare: HTMLElement[] = [];
  private readonly spareHeads: HTMLElement[] = [];
  private heads: Set<number> | null = null;
  private headHeight = 0;
  private spots: Spot[] = [];
  private rowStarts: number[] = [];
  private spotsFor = '';
  private canvasHeight = 0;
  private readonly sizer: ResizeObserver;
  private readonly onScroll = (): void => this.schedule();

  constructor(private readonly scroller: HTMLElement, private readonly canvas: HTMLElement, private readonly hooks: GridHooks) {
    this.sizer = new ResizeObserver(() => {
      const w = this.scroller.clientWidth;
      const h = this.scroller.clientHeight;
      if (w !== this.width || h !== this.viewHeight) {
        this.width = w;
        this.viewHeight = h;
        this.schedule();
      }
    });
    this.sizer.observe(this.scroller);
    this.scroller.addEventListener('scroll', this.onScroll, { passive: true });
  }

  setCount(count: number): void {
    if (count === this.count) return;
    this.count = count;
    this.schedule();
  }

  setBox(box: Box): void {
    if (box.minWidth === this.box.minWidth && box.height === this.box.height && box.gap === this.box.gap) return;
    this.box = box;
    for (const node of [...this.live.values(), ...this.spare, ...this.spareHeads]) {
      this.hooks.release(node);
      node.remove();
    }
    this.live.clear();
    this.spare.length = 0;
    this.spareHeads.length = 0;
    this.spotsFor = '';
    this.schedule();
  }

  setHeads(heads: number[] | null, height: number): void {
    const next = heads && heads.length ? new Set(heads) : null;
    const was = this.heads ? [...this.heads].join() : '';
    const now = next ? [...next].join() : '';
    if (was === now && height === this.headHeight) return;
    this.heads = next;
    this.headHeight = height;
    this.spotsFor = '';
    this.schedule();
  }

  vertical(index: number, rows: number): number {
    if (!this.heads || index < 0 || index >= this.count) return -1;
    this.layout();
    const row = this.rowOf(index);
    const target = Math.max(0, Math.min(this.rowStarts.length - 1, row + rows));
    if (target === row) return index;
    const from = this.rowStarts[target] ?? 0;
    const to = this.rowStarts[target + 1] ?? this.count;
    const here = this.spots[index];
    const middle = here ? here.x + here.w / 2 : 0;
    let best = from;
    for (let i = from; i < to; i += 1) {
      const s = this.spots[i];
      const b = this.spots[best];
      if (s && b && Math.abs(s.x + s.w / 2 - middle) < Math.abs(b.x + b.w / 2 - middle)) best = i;
    }
    return best;
  }

  columns(): number {
    return this.cols;
  }

  rowsInView(): number {
    return Math.max(1, Math.floor(this.viewHeight / (this.box.height + this.box.gap)));
  }

  nodeAt(index: number): HTMLElement | null {
    return this.live.get(this.hooks.key(index)) ?? null;
  }

  reveal(index: number): void {
    if (index < 0 || index >= this.count) return;
    this.layout();
    const step = this.box.height + this.box.gap;
    const spot = this.heads ? this.spots[index] : undefined;
    const top = spot ? spot.y : Math.floor(index / this.cols) * step;
    const bottom = top + (spot ? spot.h : this.box.height);
    if (top < this.scroller.scrollTop) this.scroller.scrollTop = top;
    else if (bottom > this.scroller.scrollTop + this.viewHeight) this.scroller.scrollTop = bottom - this.viewHeight;
    this.render();
  }

  schedule(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  render(): void {
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
    this.layout();
    const step = this.box.height + this.box.gap;
    let from: number;
    let to: number;
    if (this.heads) {
      const top = this.scroller.scrollTop - OVERSCAN_ROWS * step;
      const bottom = this.scroller.scrollTop + this.viewHeight + OVERSCAN_ROWS * step;
      from = this.firstEndingAfter(top);
      to = from;
      while (to < this.count && (this.spots[to]?.y ?? Infinity) <= bottom) to += 1;
    } else {
      const rows = Math.ceil(this.count / this.cols);
      const firstRow = Math.max(0, Math.floor(this.scroller.scrollTop / step) - OVERSCAN_ROWS);
      const lastRow = Math.min(rows, Math.ceil((this.scroller.scrollTop + this.viewHeight) / step) + OVERSCAN_ROWS);
      from = firstRow * this.cols;
      to = Math.min(this.count, lastRow * this.cols);
    }
    const wanted = new Map<string, number>();
    for (let i = from; i < to; i += 1) wanted.set(this.hooks.key(i), i);
    for (const [key, node] of this.live) {
      const index = wanted.get(key);
      if (index !== undefined && this.isHead(index) === (node.dataset.kind === 'head')) continue;
      this.live.delete(key);
      this.hooks.release(node);
      node.hidden = true;
      delete node.dataset.key;
      (node.dataset.kind === 'head' ? this.spareHeads : this.spare).push(node);
    }
    for (const [key, index] of wanted) {
      let node = this.live.get(key);
      if (!node) {
        const head = this.isHead(index);
        node = (head ? this.spareHeads.pop() : this.spare.pop()) ?? this.make(head);
        node.dataset.key = key;
        this.live.set(key, node);
      }
      this.place(node, index);
      this.hooks.fill(node, index);
      if (node.hidden) node.hidden = false;
    }
    this.hooks.range(from, to);
  }

  refill(): void {
    for (const [key, node] of this.live) {
      const index = Number(node.dataset.index);
      if (Number.isFinite(index) && this.hooks.key(index) === key) this.hooks.fill(node, index);
    }
  }

  nodes(): number {
    return this.live.size + this.spare.length;
  }

  dispose(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.sizer.disconnect();
    this.scroller.removeEventListener('scroll', this.onScroll);
  }

  private isHead(index: number): boolean {
    return !!this.heads && this.heads.has(index);
  }

  private make(head: boolean): HTMLElement {
    const node = head && this.hooks.createHead ? this.hooks.createHead() : this.hooks.create();
    node.dataset.kind = head ? 'head' : 'tile';
    node.hidden = true;
    this.canvas.appendChild(node);
    return node;
  }

  private rowOf(index: number): number {
    let low = 0;
    let high = this.rowStarts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if ((this.rowStarts[mid] ?? 0) <= index) low = mid;
      else high = mid - 1;
    }
    return low;
  }

  private firstEndingAfter(y: number): number {
    let low = 0;
    let high = this.count;
    while (low < high) {
      const mid = (low + high) >> 1;
      const s = this.spots[mid];
      if (s && s.y + s.h < y) low = mid + 1;
      else high = mid;
    }
    return low;
  }

  private measureSpots(): number {
    const { height, gap } = this.box;
    const spots: Spot[] = new Array(this.count);
    const starts: number[] = [];
    let y = 0;
    let col = 0;
    for (let i = 0; i < this.count; i += 1) {
      if (this.isHead(i)) {
        if (col > 0) { y += height + gap; col = 0; }
        starts.push(i);
        spots[i] = { x: 0, y, w: this.width, h: this.headHeight };
        y += this.headHeight + gap;
        continue;
      }
      if (col === 0) starts.push(i);
      spots[i] = { x: col * (this.tileWidth + gap), y, w: this.tileWidth, h: height };
      col += 1;
      if (col === this.cols) { col = 0; y += height + gap; }
    }
    this.spots = spots;
    this.rowStarts = starts;
    return col > 0 ? y + height : Math.max(0, y - gap);
  }

  private layout(): void {
    if (!this.width) {
      this.width = this.scroller.clientWidth;
      this.viewHeight = this.scroller.clientHeight;
    }
    const { minWidth, gap, height } = this.box;
    this.cols = Math.max(1, Math.floor((this.width + gap) / (minWidth + gap)));
    this.tileWidth = Math.max(1, Math.floor((this.width - gap * (this.cols - 1)) / this.cols));
    let total: string;
    if (this.heads) {
      const sig = `${this.count}|${this.cols}|${this.tileWidth}|${this.width}|${height}|${gap}|${this.headHeight}`;
      if (sig !== this.spotsFor) {
        this.spotsFor = sig;
        this.canvasHeight = this.measureSpots();
      }
      total = `${this.canvasHeight}px`;
    } else {
      const rows = Math.ceil(this.count / this.cols);
      total = rows ? `${rows * (height + gap) - gap}px` : '0px';
    }
    if (this.canvas.style.height !== total) this.canvas.style.height = total;
  }

  private place(node: HTMLElement, index: number): void {
    const spot = this.heads ? this.spots[index] : undefined;
    const col = index % this.cols;
    const row = Math.floor(index / this.cols);
    const x = spot ? spot.x : col * (this.tileWidth + this.box.gap);
    const y = spot ? spot.y : row * (this.box.height + this.box.gap);
    const at = `translate(${x}px, ${y}px)`;
    if (node.style.transform !== at) node.style.transform = at;
    const w = `${spot ? spot.w : this.tileWidth}px`;
    if (node.style.width !== w) node.style.width = w;
    const h = `${spot ? spot.h : this.box.height}px`;
    if (node.style.height !== h) node.style.height = h;
    const ix = String(index);
    if (node.dataset.index !== ix) node.dataset.index = ix;
  }
}
