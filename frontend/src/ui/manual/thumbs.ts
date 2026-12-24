import { el, q, setAttr, setClass, setText } from '../dom';
import { WindowGrid } from '../palette/window-grid';
import { MN } from '../manual-strings';
import { workspace } from '../workspaces';
import { want } from './artist';
import { pageName } from './bar';
import { book } from './book';
import { PageView } from './page';
import type { Page, Preview } from './types';

const DRAWN = 440;
const LEAST = 132;
const NAME_H = 22;
const GAP = 12;
const PAD = 4;

/** The pages in small, drawn only where they are looked at. */
export function pageThumbs(): HTMLElement {
  const node = el(`<div class="ui-mn-thumbs pal-scroller" role="listbox" aria-label="${MN.pages}"><div class="pal-canvas"></div></div>`);
  const canvas = q(node, '.pal-canvas');
  const views = new Map<HTMLElement, PageView>();
  const held = new Map<number, { edition: number; p: Preview; page: Page }>();
  let span: [number, number] = [0, 0];
  let settling = 0;

  const draw = (n: HTMLElement, page: number): void => {
    const got = held.get(page);
    const view = views.get(n);
    if (!view || !got) return;
    const box = q(n, '.ui-mn-thumb-paper');
    view.node.style.transform = `scale(${box.clientWidth / got.p.size[0]})`;
    view.show(got.p, got.page);
  };
  const ask = (): void => {
    if (workspace() !== 'manual' || !node.clientHeight) return;
    const edition = book.edition;
    let from = 0;
    let to = 0;
    for (let i = span[0] + 1; i <= Math.min(span[1], book.outline.length); i += 1) {
      if (held.get(i)?.edition === edition) continue;
      from ||= i;
      to = i;
    }
    if (!from) return;
    want({ key: 'thumbs', rank: 3, params: { ...book.lookParams(), page: from, to: Math.min(to, from + 11), width: DRAWN }, got: (p) => {
      if (edition < book.edition && !held.size) return;
      for (const page of p.pages) held.set(page.number, { edition, p, page });
      grid.refill();
      if (to > from + 11) later();
    } });
  };
  const later = (): void => {
    window.clearTimeout(settling);
    settling = window.setTimeout(ask, 120);
  };

  const grid = new WindowGrid(node, canvas, {
    key: (i) => `p${i + 1}`,
    create: () => {
      const n = el('<button class="ui-mn-thumb" type="button" role="option"><span class="ui-mn-thumb-paper"></span><span class="ui-mn-thumb-name"><b></b><span></span></span></button>');
      const view = new PageView();
      q(n, '.ui-mn-thumb-paper').append(view.node);
      views.set(n, view);
      n.addEventListener('click', () => book.go(Number(n.dataset.page)));
      return n;
    },
    fill: (n, i) => {
      const page = i + 1;
      if (n.dataset.page !== String(page)) {
        n.dataset.page = String(page);
        views.get(n)?.node.replaceChildren();
      }
      const info = book.outline[i];
      const name = info ? pageName(info) : '';
      setText(q(n, 'b'), String(page));
      setText(q(n, '.ui-mn-thumb-name > span'), name);
      n.title = name;
      const on = page === book.current;
      setClass(n, 'is-on', on);
      setAttr(n, 'aria-selected', String(on));
      n.tabIndex = on ? 0 : -1;
      draw(n, page);
    },
    release: () => undefined,
    range: (from, to) => {
      if (span[0] === from && span[1] === to) return;
      span = [from, to];
      later();
    },
  });
  const box = (): void => {
    const wide = Math.max(1, node.clientWidth - Math.max(PAD, GAP - (node.offsetWidth - node.clientWidth)));
    const cols = Math.max(1, Math.floor((wide + GAP) / (LEAST + GAP)));
    const w = (wide - GAP * (cols - 1)) / cols;
    grid.setBox({ minWidth: Math.floor(w), height: Math.round((w * book.size[1]) / book.size[0]) + NAME_H, gap: GAP });
  };
  new ResizeObserver(() => { box(); later(); }).observe(node);
  node.addEventListener('keydown', (e) => {
    const by = { ArrowUp: -grid.columns(), ArrowDown: grid.columns(), ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    book.go(book.current + by);
    grid.nodeAt(book.current - 1)?.focus({ preventScroll: true });
  });
  book.on('model', () => {
    held.clear();
    for (const v of views.values()) v.node.replaceChildren();
  });
  book.on('pages', () => {
    grid.setCount(book.empty ? 0 : book.outline.length);
    for (const n of held.keys()) if (n > book.outline.length) held.delete(n);
    box();
    grid.refill();
    later();
  });
  book.on('current', () => {
    grid.reveal(book.current - 1);
    grid.refill();
    later();
  });
  return node;
}
