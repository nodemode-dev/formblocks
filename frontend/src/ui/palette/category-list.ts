import { patchList, setAttr, setClass, setText } from '../dom';
import { glyph } from './glyphs';
import { WORDS } from './strings';
import { Thumbs } from './thumbs';
import type { Category } from './types';
import './category-list.css';

export interface CategoryHooks {
  open(name: string): void;
  star(name: string): void;
  reorder(names: string[]): void;
  leave(): void;
}

const DRAG_TYPE = 'application/x-formblocks-category';
const PICTURE_PX = 32;

export class CategoryList {
  readonly node: HTMLElement;
  private readonly list: HTMLElement;
  private items: Category[] = [];
  private active = 0;
  private dragging = '';
  private readonly thumbs: Thumbs;

  constructor(private readonly hooks: CategoryHooks, draw: (part: string, colour: number, px: number) => Promise<string>) {
    this.node = document.createElement('div');
    this.node.className = 'pal-scroller pp-cats-scroll';
    this.thumbs = new Thumbs(draw, this.node);
    this.list = document.createElement('div');
    this.list.className = 'pp-cats';
    this.list.tabIndex = 0;
    this.list.setAttribute('role', 'listbox');
    this.list.setAttribute('aria-label', WORDS.parts.categories);
    this.node.appendChild(this.list);
    this.list.addEventListener('click', this.onClick);
    this.list.addEventListener('keydown', this.onKey);
    this.list.addEventListener('dragstart', this.onDragStart);
    this.list.addEventListener('dragover', this.onDragOver);
    this.list.addEventListener('drop', this.onDrop);
    this.list.addEventListener('dragend', this.onDragEnd);
  }

  set(items: Category[]): void {
    this.items = items;
    this.active = Math.min(this.active, Math.max(0, items.length - 1));
    patchList(this.list, items, {
      key: (c) => c.name,
      create: () => this.row(),
      update: (node, c) => this.fill(node, c),
    });
    this.mark();
  }

  count(): number {
    return this.items.length;
  }

  focus(): void {
    this.list.focus({ preventScroll: true });
    this.reveal();
  }

  dispose(): void {
    this.thumbs.dispose();
  }

  focused(): boolean {
    return document.activeElement === this.list;
  }

  private row(): HTMLElement {
    const node = document.createElement('div');
    node.className = 'pp-cat';
    node.setAttribute('role', 'option');
    node.draggable = true;
    node.innerHTML = `<span class="pp-cat-grip" title="${WORDS.parts.moveCategory}">${glyph('grip')}</span>`
      + `<span class="pp-cat-pic"><img alt="" draggable="false"></span><span class="pp-cat-name"></span><span class="pp-cat-count"></span>`
      + `<button type="button" class="pp-cat-star" tabindex="-1">${glyph('star')}</button>`;
    this.thumbs.watch(node);
    return node;
  }

  private fill(node: HTMLElement, c: Category): void {
    node.id = `pp-cat-${c.name.replace(/[^A-Za-z0-9_-]/g, '_')}`;
    setText(node.querySelector('.pp-cat-name'), c.name);
    setText(node.querySelector('.pp-cat-count'), c.count.toLocaleString('en'));
    setClass(node, 'is-starred', c.starred);
    if (c.sample) this.thumbs.assign(node, c.sample, PICTURE_PX * Math.min(2, Math.ceil(window.devicePixelRatio || 1)));
    else this.thumbs.release(node);
    const star = node.querySelector<HTMLButtonElement>('.pp-cat-star');
    if (star) {
      const label = c.starred ? WORDS.parts.unstarCategory : WORDS.parts.starCategory;
      setAttr(star, 'aria-label', label);
      setAttr(star, 'title', label);
      setAttr(star, 'aria-pressed', c.starred ? 'true' : 'false');
    }
    setAttr(node, 'aria-label', `${c.name}, ${WORDS.parts.count(c.count)}`);
  }

  private mark(): void {
    const rows = Array.from(this.list.children) as HTMLElement[];
    rows.forEach((row, i) => {
      setClass(row, 'is-active', i === this.active);
      setAttr(row, 'aria-selected', i === this.active ? 'true' : 'false');
    });
    const current = rows[this.active];
    if (current) setAttr(this.list, 'aria-activedescendant', current.id);
  }

  private reveal(): void {
    const row = this.list.children[this.active] as HTMLElement | undefined;
    if (!row) return;
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (top < this.node.scrollTop) this.node.scrollTop = top;
    else if (bottom > this.node.scrollTop + this.node.clientHeight) this.node.scrollTop = bottom - this.node.clientHeight;
  }

  private nameOf(target: EventTarget | null): string {
    const row = (target as HTMLElement | null)?.closest<HTMLElement>('.pp-cat');
    return row?.dataset.key ?? '';
  }

  private move(name: string, to: number): void {
    const names = this.items.map((c) => c.name).filter((n) => n !== name);
    names.splice(Math.max(0, Math.min(to, names.length)), 0, name);
    this.hooks.reorder(names);
  }

  private readonly onClick = (event: MouseEvent): void => {
    const name = this.nameOf(event.target);
    if (!name) return;
    this.active = this.items.findIndex((c) => c.name === name);
    this.mark();
    if ((event.target as HTMLElement).closest('.pp-cat-star')) this.hooks.star(name);
    else if (!(event.target as HTMLElement).closest('.pp-cat-grip')) this.hooks.open(name);
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    const current = this.items[this.active];
    if (!current || event.ctrlKey || event.metaKey) return;
    let next = this.active;
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      this.active = Math.max(0, Math.min(this.items.length - 1, this.active + (event.key === 'ArrowUp' ? -1 : 1)));
      this.move(current.name, this.active);
      return;
    }
    if (event.altKey) return;
    switch (event.key) {
      case 'ArrowDown': next += 1; break;
      case 'ArrowUp':
        if (this.active === 0) {
          event.preventDefault();
          this.hooks.leave();
          return;
        }
        next -= 1;
        break;
      case 'Home': next = 0; break;
      case 'End': next = this.items.length - 1; break;
      case 'Enter': event.preventDefault(); this.hooks.open(current.name); return;
      case 's': case 'S': event.preventDefault(); this.hooks.star(current.name); return;
      default: return;
    }
    event.preventDefault();
    this.active = Math.max(0, Math.min(this.items.length - 1, next));
    this.mark();
    this.reveal();
  };

  private readonly onDragStart = (event: DragEvent): void => {
    const name = this.nameOf(event.target);
    if (!name || !event.dataTransfer) return;
    this.dragging = name;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(DRAG_TYPE, name);
    (event.target as HTMLElement).classList.add('is-dragging');
  };

  private readonly onDragOver = (event: DragEvent): void => {
    if (!this.dragging) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    const over = this.nameOf(event.target);
    for (const row of Array.from(this.list.children) as HTMLElement[]) setClass(row, 'is-drop', row.dataset.key === over && over !== this.dragging);
  };

  private readonly onDrop = (event: DragEvent): void => {
    if (!this.dragging) return;
    event.preventDefault();
    const over = this.nameOf(event.target);
    const name = this.dragging;
    this.onDragEnd();
    if (!over || over === name) return;
    const to = this.items.filter((c) => c.name !== name).findIndex((c) => c.name === over);
    this.move(name, to);
  };

  private readonly onDragEnd = (): void => {
    this.dragging = '';
    for (const row of Array.from(this.list.children) as HTMLElement[]) {
      setClass(row, 'is-drop', false);
      setClass(row, 'is-dragging', false);
    }
  };
}
