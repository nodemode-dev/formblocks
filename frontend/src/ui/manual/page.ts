import { el, patchList, setAttr, setClass, setHtml, setText } from '../dom';
import { loadPicture, onPictureReady, pictureUrl } from './artist';
import type { Item, Page, Preview, Rect, Thing } from './types';

const PICK = new Set(['picture', 'parts', 'number', 'sub', 'detail', 'note', 'page_number', 'title', 'heading']);
const GROUP: Record<string, string> = { group: 'number' };
const ACROSS: Record<string, string> = { left: 'left', center: 'center', right: 'right' };

interface Row { key: string; group: string; item: Item }

const n2 = (v: number): string => String(Math.round(v * 100) / 100);
const views = new Set<PageView>();

onPictureReady((id) => { for (const v of views) v.arrived(id); });

export const thingKey = (i: Item): string => {
  const name = GROUP[i.el ?? ''] ?? i.el ?? '';
  return `${name}|${i.step ?? ''}|${i.submodel ?? ''}|${i.detail ?? i.note ?? ''}`;
};

function spread(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r[0]));
  const y = Math.min(...rects.map((r) => r[1]));
  return [x, y, Math.max(...rects.map((r) => r[0] + r[2])) - x, Math.max(...rects.map((r) => r[1] + r[3])) - y];
}

/** The part of an element that a person moves: not the ring, line or arrow that points from it. */
export const held = (i: Item): boolean => !!i.rect && !i.ring && !i.halo && i.kind !== 'arrow' && i.kind !== 'line';

export function thingsOf(page: Page): Thing[] {
  const found = new Map<string, Item[]>();
  for (const i of page.items) {
    const name = GROUP[i.el ?? ''] ?? i.el ?? '';
    if (!PICK.has(name) || !held(i) || i.fd_only) continue;
    if (name === 'picture' && page.kind !== 'steps' && !i.main) continue;
    if (name === 'heading' && page.kind !== 'cover') continue;
    const key = name === 'picture' && page.kind !== 'steps' ? `picture|${found.size}||` : thingKey(i);
    found.set(key, [...found.get(key) ?? [], i]);
  }
  return [...found].map(([key, items]) => {
    const first = items[0] as Item;
    const drawn = items.find((i) => i.zoomed);
    return {
      key, el: key.split('|')[0] ?? '', step: first.step ?? null, submodel: first.submodel ?? null, n: first.detail ?? first.note ?? 0,
      auto: first.auto === true, about: drawn?.about ?? [], rect: spread(items.map((i) => i.rect as Rect)), zoomed: drawn?.zoomed ?? null,
    };
  }).sort((a, b) => b.rect[2] * b.rect[3] - a.rect[2] * a.rect[3]);
}

/** Draws one laid out page in points and patches it in place; the box around it scales it. */
export class PageView {
  readonly node = el('<div class="ui-mn-page" data-no-i18n></div>');
  private paper: Preview | null = null;
  private readonly waiting = new Map<string, Set<HTMLImageElement>>();

  constructor() { views.add(this); }

  dispose(): void {
    views.delete(this);
    this.node.remove();
  }

  show(p: Preview, page: Page): void {
    this.paper = p;
    const counts = new Map<string, number>();
    const rows: Row[] = page.items.map((item) => {
      const group = thingKey(item);
      const slant = (item.kind === 'line' && item.from && item.to && item.from[0] !== item.to[0] && item.from[1] !== item.to[1]) || item.kind === 'arrow';
      const base = `${group}|${slant ? 'svg' : item.kind}${item.fd_only ? 's' : ''}`;
      const at = counts.get(base) ?? 0;
      counts.set(base, at + 1);
      return { key: `${base}|${at}`, group, item };
    });
    this.node.style.width = `${p.size[0]}px`;
    this.node.style.height = `${p.size[1]}px`;
    this.node.style.background = p.palette.paper ?? '';
    patchList(this.node, rows, { key: (r) => r.key, create: (r) => this.make(r), update: (n, r) => this.fill(n, r) });
  }

  nodes(group: string): HTMLElement[] { return Array.from(this.node.children).filter((n) => (n as HTMLElement).dataset.group === group) as HTMLElement[]; }

  arrived(id: string): void {
    const list = this.waiting.get(id);
    if (!list) return;
    this.waiting.delete(id);
    void loadPicture(id).then((url) => { if (url) for (const img of list) this.put(img, id, url); });
  }

  private colour(role: string | null | undefined, hex?: string | null): string {
    return hex ?? (role ? this.paper?.palette[role] ?? role : 'transparent');
  }

  private make(r: Row): HTMLElement {
    const { item } = r;
    if (item.kind === 'image') return el('<img class="ui-mn-img" alt="" draggable="false">');
    if (item.kind === 'text') return el('<div class="ui-mn-text"></div>');
    return el('<div class="ui-mn-shape"></div>');
  }

  private place(n: HTMLElement, r: Rect): void {
    const s = n.style;
    s.left = `${n2(r[0])}px`;
    s.top = `${n2(r[1])}px`;
    s.width = `${n2(r[2])}px`;
    s.height = `${n2(r[3])}px`;
  }

  private fill(n: HTMLElement, { item, group }: Row): void {
    setAttr(n, 'data-group', group);
    setClass(n, 'is-held', held(item));
    n.style.transform = '';
    if (item.kind === 'text') { this.fillText(n, item); return; }
    if (item.kind === 'image') { this.fillImage(n as HTMLImageElement, item); return; }
    if (item.kind === 'line' || item.kind === 'arrow') { this.fillLine(n, item); return; }
    this.place(n, item.rect as Rect);
    n.style.background = this.colour(item.fill, item.hex);
    n.style.border = item.stroke ? `${item.weight ?? 1}px solid ${this.colour(item.stroke)}` : '';
    n.style.borderRadius = item.kind === 'ellipse' ? '50%' : `${item.corner ?? 0}px`;
    if (item.fd_only) setClass(n, 'is-behind', (n.previousElementSibling as HTMLElement | null)?.classList.contains('is-drawn') === true);
  }

  private fillText(n: HTMLElement, i: Item): void {
    this.place(n, i.rect as Rect);
    const s = n.style;
    s.fontFamily = (i.font === 'display' ? this.paper?.fonts.display : this.paper?.fonts.text) ?? '';
    s.fontSize = `${i.size ?? 10}px`;
    s.fontWeight = i.bold ? '700' : '400';
    s.color = this.colour(i.color);
    s.textAlign = ACROSS[i.align ?? 'left'] ?? 'left';
    setClass(n, 'is-caps', i.caps === true);
    setText(n, i.text ?? '');
  }

  private fillLine(n: HTMLElement, i: Item): void {
    const [x1, y1] = i.from as [number, number];
    const [x2, y2] = i.to as [number, number];
    const weight = i.weight ?? 1;
    const straight = i.kind === 'line' && (x1 === x2 || y1 === y2);
    if (straight) {
      this.place(n, [Math.min(x1, x2), Math.min(y1, y2), Math.max(Math.abs(x2 - x1), weight), Math.max(Math.abs(y2 - y1), weight)]);
      n.style.background = this.colour(i.stroke);
      return;
    }
    const head = i.kind === 'arrow' ? i.head ?? 7 : 0;
    const passes: Array<[string, number]> = i.kind === 'arrow' && typeof i.halo === 'string' ? [[this.colour(i.halo), weight + 2.4], [this.colour(i.stroke), weight]] : [[this.colour(i.stroke), weight]];
    const long = Math.hypot(x2 - x1, y2 - y1) || 1;
    const [ux, uy] = [(x2 - x1) / long, (y2 - y1) / long];
    const room = head + weight + 4;
    const [left, top] = [Math.min(x1, x2) - room, Math.min(y1, y2) - room];
    const at = (x: number, y: number): string => `${n2(x - left)} ${n2(y - top)}`;
    const deep = Math.min(head, long * 0.6);
    const shapes = passes.map(([colour, w]) => {
      const shaft = `<path d="M${at(x1, y1)} L${at(x2 - ux * deep * 0.8, y2 - uy * deep * 0.8)}" stroke="${colour}" stroke-width="${n2(w)}" stroke-linecap="round" fill="none"/>`;
      if (!head) return shaft;
      return `${shaft}<path d="M${at(x2, y2)} L${at(x2 - ux * deep - uy * deep * 0.45, y2 - uy * deep + ux * deep * 0.45)} L${at(x2 - ux * deep + uy * deep * 0.45, y2 - uy * deep - ux * deep * 0.45)} Z" fill="${colour}" stroke="${colour}" stroke-width="${n2(w - weight)}" stroke-linejoin="round"/>`;
    }).join('');
    const [w, h] = [Math.abs(x2 - x1) + 2 * room, Math.abs(y2 - y1) + 2 * room];
    this.place(n, [left, top, w, h]);
    const svg = `<svg viewBox="0 0 ${n2(w)} ${n2(h)}" width="100%" height="100%">${shapes}</svg>`;
    setHtml(n, svg, svg);
  }

  private fillImage(n: HTMLImageElement, i: Item): void {
    this.place(n, i.rect as Rect);
    n.style.borderRadius = i.clip === 'round' ? '50%' : i.clip === 'rounded' ? `${i.corner ?? 0}px` : '';
    const id = i.picture;
    if (!id || n.dataset.wants === id) return;
    n.dataset.wants = id;
    const have = pictureUrl(id);
    if (have) { this.put(n, id, have); return; }
    if (i.ready) {
      void loadPicture(id).then((url) => { if (url) this.put(n, id, url); else this.wait(id, n); });
      return;
    }
    this.wait(id, n);
  }

  private wait(id: string, n: HTMLImageElement): void {
    const set = this.waiting.get(id) ?? new Set();
    set.add(n);
    this.waiting.set(id, set);
  }

  private put(n: HTMLImageElement, id: string, url: string): void {
    if (n.dataset.wants !== id) return;
    if (n.getAttribute('src') !== url) n.src = url;
    setClass(n, 'is-drawn', true);
    const after = n.nextElementSibling;
    if (after instanceof HTMLElement && after.dataset.key?.includes('|rects|')) setClass(after, 'is-behind', true);
  }
}
