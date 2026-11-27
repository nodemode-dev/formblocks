import './window-grid.css';

export interface Box { minWidth: number; height: number; gap: number }

export interface GridHooks {
  key(index: number): string;
  create(): HTMLElement;
  fill(node: HTMLElement, index: number): void;
  release(node: HTMLElement): void;
  range(from: number, to: number): void;
}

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
    for (const node of [...this.live.values(), ...this.spare]) {
      this.hooks.release(node);
      node.remove();
    }
    this.live.clear();
    this.spare.length = 0;
    this.schedule();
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
    const top = Math.floor(index / this.cols) * step;
    const bottom = top + this.box.height;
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
    const rows = Math.ceil(this.count / this.cols);
    const firstRow = Math.max(0, Math.floor(this.scroller.scrollTop / step) - OVERSCAN_ROWS);
    const lastRow = Math.min(rows, Math.ceil((this.scroller.scrollTop + this.viewHeight) / step) + OVERSCAN_ROWS);
    const from = firstRow * this.cols;
    const to = Math.min(this.count, lastRow * this.cols);
    const wanted = new Map<string, number>();
    for (let i = from; i < to; i += 1) wanted.set(this.hooks.key(i), i);
    for (const [key, node] of this.live) {
      if (wanted.has(key)) continue;
      this.live.delete(key);
      this.hooks.release(node);
      node.hidden = true;
      delete node.dataset.key;
      this.spare.push(node);
    }
    for (const [key, index] of wanted) {
      let node = this.live.get(key);
      if (!node) {
        node = this.spare.pop() ?? this.make();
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

  private make(): HTMLElement {
    const node = this.hooks.create();
    node.hidden = true;
    this.canvas.appendChild(node);
    return node;
  }

  private layout(): void {
    if (!this.width) {
      this.width = this.scroller.clientWidth;
      this.viewHeight = this.scroller.clientHeight;
    }
    const { minWidth, gap, height } = this.box;
    this.cols = Math.max(1, Math.floor((this.width + gap) / (minWidth + gap)));
    this.tileWidth = Math.max(1, Math.floor((this.width - gap * (this.cols - 1)) / this.cols));
    const rows = Math.ceil(this.count / this.cols);
    const total = rows ? `${rows * (height + gap) - gap}px` : '0px';
    if (this.canvas.style.height !== total) this.canvas.style.height = total;
  }

  private place(node: HTMLElement, index: number): void {
    const col = index % this.cols;
    const row = Math.floor(index / this.cols);
    const x = col * (this.tileWidth + this.box.gap);
    const y = row * (this.box.height + this.box.gap);
    const at = `translate(${x}px, ${y}px)`;
    if (node.style.transform !== at) node.style.transform = at;
    const w = `${this.tileWidth}px`;
    if (node.style.width !== w) node.style.width = w;
    const h = `${this.box.height}px`;
    if (node.style.height !== h) node.style.height = h;
    const ix = String(index);
    if (node.dataset.index !== ix) node.dataset.index = ix;
  }
}
