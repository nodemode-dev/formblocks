import { api } from '../../io/api';
import { el } from '../dom';
import { loadPicture } from './artist';
import { book } from './book';
import { PageView } from './page';
import type { Preview } from './types';

const WIDTH = 2000;
const AT_ONCE = 4;
let clear: (() => void) | null = null;
window.addEventListener('afterprint', () => clear?.());

/** Every page as it stands, handed to the system's print window; nothing of it is seen on the screen. */
export async function printManual(progress: (done: number, of: number) => void): Promise<void> {
  clear?.();
  const box = el('<div class="ui-mn-print" aria-hidden="true"></div>');
  const views: PageView[] = [];
  const rule = document.createElement('style');
  let sheet: Preview | null = null;
  clear = () => {
    clear = null;
    for (const v of views) v.dispose();
    rule.remove();
    box.remove();
  };
  try {
    for (let from = 1; !sheet || from <= sheet.count; from += AT_ONCE) {
      const p = (await api.runLong('manual.preview', { ...book.lookParams(), page: from, to: from + AT_ONCE - 1, width: WIDTH, wait: true })).result as Preview;
      sheet = p;
      await Promise.all(p.pages.flatMap((page) => page.items.map((i) => (i.picture ? loadPicture(i.picture) : null))));
      for (const page of p.pages) {
        const view = new PageView();
        view.show(p, page);
        views.push(view);
        const leaf = el('<div class="ui-mn-leaf"></div>');
        leaf.append(view.node);
        box.append(leaf);
      }
      progress(Math.min(p.count, from + AT_ONCE - 1), p.count);
    }
    const [w, h] = sheet.size;
    rule.textContent = `@page { size: ${w}pt ${h}pt; margin: 0; } @media print { .ui-mn-leaf { width: ${w}pt; height: ${h}pt; } }`;
    document.head.append(rule);
    document.body.append(box);
    await Promise.all(Array.from(box.querySelectorAll('img')).map((i) => i.decode().catch(() => undefined)));
  } catch (err) {
    clear?.();
    throw err;
  }
  window.print();
}
