const SLOP = 5;
const HOLD_MS = 280;
const EDGE = 28;
const SPEED = 9;

export interface SortOptions {
  lists: () => HTMLElement[];
  item: string;
  active: () => boolean;
  accepts?: (list: HTMLElement, item: HTMLElement) => boolean;
  onDrop: (item: HTMLElement, list: HTMLElement) => void;
}

function scrollerOf(node: HTMLElement): HTMLElement | null {
  for (let n = node.parentElement; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n;
  return null;
}

export function sortable(root: HTMLElement, o: SortOptions): void {
  let drag: { item: HTMLElement; id: number; x: number; y: number; touch: boolean; live: boolean; timer: number; list: HTMLElement; next: Element | null; scroller: HTMLElement | null; frame: number; at: { x: number; y: number } } | null = null;
  let block = false;

  const begin = (): void => {
    if (!drag) return;
    drag.live = true;
    drag.scroller = scrollerOf(drag.item);
    drag.item.classList.add('is-held');
    document.documentElement.classList.add('is-sorting');
    drag.frame = requestAnimationFrame(creep);
  };

  const place = (x: number, y: number): void => {
    if (!drag) return;
    const { item } = drag;
    const over = document.elementFromPoint(x, y);
    const list = o.lists().find((l) => l.contains(over)) ?? o.lists().find((l) => { const r = l.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
    if (!list || (o.accepts && !o.accepts(list, item))) return;
    const target = over?.closest<HTMLElement>(o.item);
    if (!target || !list.contains(target)) {
      const last = list.querySelectorAll<HTMLElement>(o.item);
      const end = last[last.length - 1];
      const r = end?.getBoundingClientRect();
      if (item.parentElement !== list || (r && end !== item && y > r.bottom)) list.append(item);
      return;
    }
    if (target === item) return;
    const r = target.getBoundingClientRect();
    const items = Array.from(list.children);
    const inList = item.parentElement === list;
    const flows = !!inList && Math.abs(item.getBoundingClientRect().top - r.top) < r.height / 2;
    const rtl = getComputedStyle(list).direction === 'rtl';
    const past = flows ? (rtl ? x < r.left + r.width / 2 : x > r.left + r.width / 2) : y > r.top + r.height / 2;
    const wide = r.width < list.clientWidth * 0.75;
    const after = wide && inList ? items.indexOf(item) < items.indexOf(target) : past;
    if (wide && inList && flows && past !== after) return;
    list.insertBefore(item, after ? target.nextSibling : target);
  };

  const creep = (): void => {
    if (!drag?.live) return;
    const box = drag.scroller?.getBoundingClientRect();
    if (box && drag.scroller) {
      const { y, x } = drag.at;
      const by = y < box.top + EDGE ? -SPEED : y > box.bottom - EDGE ? SPEED : 0;
      if (by) { const was = drag.scroller.scrollTop; drag.scroller.scrollTop += by; if (drag.scroller.scrollTop !== was) place(x, y); }
    }
    drag.frame = requestAnimationFrame(creep);
  };

  const finish = (keep: boolean): void => {
    if (!drag) return;
    const d = drag;
    drag = null;
    window.clearTimeout(d.timer);
    cancelAnimationFrame(d.frame);
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', up);
    document.removeEventListener('pointercancel', cancel);
    document.removeEventListener('keydown', key, true);
    document.documentElement.classList.remove('is-sorting');
    d.item.classList.remove('is-held');
    if (!d.live) return;
    block = true;
    window.setTimeout(() => { block = false; }, 0);
    if (!keep) { d.list.insertBefore(d.item, d.next); return; }
    const list = d.item.parentElement as HTMLElement;
    if (list !== d.list || d.item.nextElementSibling !== d.next) o.onDrop(d.item, list);
  };

  const move = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.at = { x: e.clientX, y: e.clientY };
    if (!drag.live) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < SLOP) return;
      if (drag.touch) { finish(false); return; }
      begin();
    }
    e.preventDefault();
    place(e.clientX, e.clientY);
  };
  const up = (e: PointerEvent): void => { if (drag?.id === e.pointerId) finish(true); };
  const cancel = (e: PointerEvent): void => { if (drag?.id === e.pointerId) finish(false); };
  const key = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || !drag?.live) return;
    e.preventDefault();
    e.stopPropagation();
    finish(false);
  };

  root.addEventListener('pointerdown', (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>(o.item);
    if (!item || e.button !== 0 || drag || !o.active() || (e.target as HTMLElement).closest('input, [data-press]')) return;
    const touch = e.pointerType === 'touch';
    drag = { item, id: e.pointerId, x: e.clientX, y: e.clientY, touch, live: false, timer: 0, list: item.parentElement as HTMLElement, next: item.nextElementSibling, scroller: null, frame: 0, at: { x: e.clientX, y: e.clientY } };
    if (touch) drag.timer = window.setTimeout(begin, HOLD_MS);
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', cancel);
    document.addEventListener('keydown', key, true);
  });
  root.addEventListener('touchmove', (e) => { if (drag?.live) e.preventDefault(); }, { passive: false });
  root.addEventListener('contextmenu', (e) => { if (drag) { e.preventDefault(); e.stopPropagation(); } }, true);
  root.addEventListener('click', (e) => { if (block) { e.preventDefault(); e.stopPropagation(); } }, true);
}
