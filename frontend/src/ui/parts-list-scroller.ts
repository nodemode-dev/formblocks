import { LOOK_EVENT } from './app-look';
import { el, setAttr, setClass, setHidden } from './dom';

export interface RowScrollerOptions<T> {
  rowVar: string;
  idPrefix: string;
  key: (item: T) => string;
  create: (item: T) => HTMLElement;
  kind?: (item: T) => string;
  update: (node: HTMLElement, item: T, index: number) => void;
  release?: (node: HTMLElement) => void;
  activate?: (item: T, index: number, e: KeyboardEvent) => void;
  side?: (item: T, index: number, dir: 'in' | 'out') => void;
}

const OVER = 4;

export class RowScroller<T> {
  readonly canvas: HTMLElement;
  private items: T[] = [];
  private readonly live = new Map<string, HTMLElement>();
  private readonly spare = new Map<string, HTMLElement[]>();
  private readonly cooling: HTMLElement[] = [];
  private pad = -1;
  private field: HTMLElement | null = null;
  private readonly marks = new Map<number, HTMLElement>();
  private readonly spareMarks: HTMLElement[] = [];
  private h = 0;
  private height = -1;
  private cur = -1;
  private queued = false;

  constructor(readonly host: HTMLElement, private readonly o: RowScrollerOptions<T>) {
    this.canvas = el('<div class="ui-vlist-canvas" role="presentation"></div>');
    host.append(this.canvas);
    host.addEventListener('scroll', () => this.schedule(), { passive: true });
    new ResizeObserver(() => this.schedule()).observe(host);
    host.addEventListener('pointerdown', (e) => {
      const node = (e.target as HTMLElement).closest<HTMLElement>('.ui-vlist-canvas > [data-index]');
      if (node) this.setCurrent(Number(node.dataset.index), false);
    });
    host.addEventListener('focus', () => {
      if (this.cur < 0 && this.items.length) this.setCurrent(0, true);
    });
    host.addEventListener('keydown', (e) => this.key(e));
    document.addEventListener(LOOK_EVENT, () => this.remeasure());
  }

  private remeasure(): void {
    const old = this.h;
    const topRow = old > 0 ? Math.round(this.host.scrollTop / old) : 0;
    this.h = 0;
    this.pad = -1;
    for (const mark of this.marks.values()) {
      setHidden(mark, true);
      this.spareMarks.push(mark);
    }
    this.marks.clear();
    const h = this.rowH();
    if (!h) return;
    this.render(topRow * h);
    if (this.host.scrollTop !== topRow * h) this.host.scrollTop = topRow * h;
  }

  get length(): number { return this.items.length; }
  get current(): number { return this.cur; }
  itemAt(index: number): T | undefined { return this.items[index]; }

  get currentIndex(): number { return this.cur; }

  setItems(items: T[]): void {
    const before = this.cur >= 0 ? this.items[this.cur] : undefined;
    const kept = before === undefined ? '' : this.o.key(before);
    this.items = items;
    if (this.cur >= 0) {
      const again = kept ? items.findIndex((it) => this.o.key(it) === kept) : -1;
      this.cur = again >= 0 ? again : Math.min(this.cur, items.length - 1);
    }
    this.render();
  }

  refresh(): void { this.render(); }

  leadFrom(field: HTMLElement): void {
    this.field = field;
    field.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' || !this.items.length) return;
      e.preventDefault();
      this.host.focus();
      if (this.cur < 0) this.setCurrent(0, true);
    });
  }

  indexOfKey(key: string): number { return this.items.findIndex((it) => this.o.key(it) === key); }

  setCurrent(index: number, reveal = true): void {
    if (!this.items.length) { this.cur = -1; this.render(); return; }
    this.cur = Math.max(0, Math.min(index, this.items.length - 1));
    if (reveal) this.reveal(this.cur);
    this.render();
  }

  reveal(index: number): void {
    const h = this.rowH();
    const view = this.host.clientHeight;
    if (!h || !view) return;
    const top = index * h;
    const whole = Math.max(1, Math.floor(view / h));
    let to = -1;
    if (top < this.host.scrollTop) to = top;
    else if (top + h > this.host.scrollTop + view) to = Math.max(0, (index - whole + 1) * h);
    if (to < 0) return;
    this.render(to);
    this.host.scrollTop = to;
  }

  private rowH(): number {
    if (this.h > 0) return this.h;
    const v = parseFloat(getComputedStyle(this.host).getPropertyValue(this.o.rowVar));
    if (v > 0) this.h = v;
    return this.h;
  }

  private schedule(): void {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => { this.queued = false; this.render(); });
  }

  private render(at?: number): void {
    const h = this.rowH();
    const n = this.items.length;
    if (!h) return;
    const view = this.host.clientHeight || h * 24;
    const exact = this.host.getBoundingClientRect().height || view;
    if (this.pad < 0) this.pad = parseFloat(getComputedStyle(this.host).paddingBottom) || 0;
    const slack = Math.ceil((((exact - this.pad) % h) + h) % h);
    const height = n * h + (n * h > view ? slack : 0);
    if (height !== this.height) { this.height = height; this.canvas.style.height = `${height}px`; }
    const top = at ?? this.host.scrollTop;
    const first = Math.max(0, Math.floor(top / h) - OVER);
    const last = Math.min(n, Math.ceil((top + view) / h) + OVER);
    const want = new Map<string, number>();
    for (let i = first; i < last; i++) want.set(this.o.key(this.items[i] as T), i);
    for (const [k, node] of this.live) {
      const i = want.get(k);
      if (i !== undefined && node.dataset.kind === this.kindOf(this.items[i] as T)) continue;
      this.live.delete(k);
      this.drop(node);
    }
    for (const [k, i] of want) {
      let node = this.live.get(k);
      if (!node) {
        const kind = this.kindOf(this.items[i] as T);
        node = this.spare.get(kind)?.pop() ?? this.make(this.items[i] as T, kind);
        this.live.set(k, node);
        node.dataset.key = k;
      }
      const at = `translateY(${i * h}px)`;
      if (node.style.transform !== at) node.style.transform = at;
      node.dataset.index = String(i);
      setAttr(node, 'id', `${this.o.idPrefix}-${i}`);
      setAttr(node, 'aria-posinset', String(i + 1));
      setAttr(node, 'aria-setsize', String(n));
      setClass(node, 'is-current', i === this.cur);
      this.o.update(node, this.items[i] as T, i);
      setHidden(node, false);
    }
    for (const [i, mark] of this.marks) {
      if (i >= first && i < last) continue;
      this.marks.delete(i);
      setHidden(mark, true);
      this.spareMarks.push(mark);
    }
    for (let i = first; i < last; i++) {
      if (this.marks.has(i)) continue;
      const mark = this.spareMarks.pop() ?? this.canvas.appendChild(el('<div class="ui-vlist-mark" aria-hidden="true"></div>'));
      mark.style.transform = `translateY(${i * h}px)`;
      setHidden(mark, false);
      this.marks.set(i, mark);
    }
    if (this.cur >= 0 && this.cur < n) setAttr(this.host, 'aria-activedescendant', `${this.o.idPrefix}-${this.cur}`);
    else this.host.removeAttribute('aria-activedescendant');
  }

  private kindOf(item: T): string { return this.o.kind?.(item) ?? ''; }

  private drop(node: HTMLElement): void {
    setHidden(node, true);
    this.o.release?.(node);
    this.cooling.push(node);
    if (this.cooling.length > 1) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      for (const done of this.cooling.splice(0)) {
        if (!done.hidden) continue;
        const kind = done.dataset.kind ?? '';
        const pile = this.spare.get(kind) ?? [];
        pile.push(done);
        this.spare.set(kind, pile);
      }
    }));
  }

  private make(item: T, kind: string): HTMLElement {
    const node = this.o.create(item);
    node.dataset.kind = kind;
    this.canvas.append(node);
    return node;
  }

  private key(e: KeyboardEvent): void {
    const n = this.items.length;
    if (!n || e.target !== this.host) return;
    const page = Math.max(1, Math.floor(this.host.clientHeight / (this.rowH() || 1)) - 1);
    const at = this.cur < 0 ? 0 : this.cur;
    let next = -1;
    switch (e.key) {
      case 'ArrowDown': next = this.cur < 0 ? 0 : at + 1; break;
      case 'ArrowUp':
        if (at === 0 && this.field) { e.preventDefault(); this.field.focus(); return; }
        next = at - 1;
        break;
      case 'PageDown': next = at + page; break;
      case 'PageUp': next = at - page; break;
      case 'Home': next = 0; break;
      case 'End': next = n - 1; break;
      case 'ArrowRight':
      case 'ArrowLeft':
        if (!this.o.side || this.cur < 0) return;
        e.preventDefault();
        this.o.side(this.items[this.cur] as T, this.cur, e.key === 'ArrowRight' ? 'in' : 'out');
        return;
      case 'Enter':
      case ' ':
        if (!this.o.activate || this.cur < 0 || (e.key === 'Enter' && (e.ctrlKey || e.metaKey || e.altKey))) return;
        e.preventDefault();
        this.o.activate(this.items[this.cur] as T, this.cur, e);
        return;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
    this.setCurrent(next, true);
  }
}
