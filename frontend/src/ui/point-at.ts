import '../styles/guide.css';
import { el, setHidden } from './dom';

const SHOW_MS = 2600;
const PAD = 4;

export interface Ring { over(node: Element | null): DOMRect | null; remove(): void }

export function seen(node: HTMLElement | null): node is HTMLElement {
  if (!node || node.closest('[inert]') || !node.getClientRects().length) return false;
  return getComputedStyle(node).visibility !== 'hidden';
}

export function makeRing(): Ring {
  const node = el('<div class="ui-point-ring" aria-hidden="true" hidden></div>');
  document.body.append(node);
  let last = '';
  return {
    over(target) {
      const r = target?.isConnected ? target.getBoundingClientRect() : null;
      const there = !!r && r.width > 0 && r.height > 0;
      setHidden(node, !there);
      if (!there) { last = ''; return null; }
      const left = Math.max(PAD, r.left - PAD), top = Math.max(PAD, r.top - PAD);
      const right = Math.min(window.innerWidth - PAD, r.right + PAD), bottom = Math.min(window.innerHeight - PAD, r.bottom + PAD);
      const now = [left, top, right - left, bottom - top].map(Math.round).join(' ');
      if (now !== last) {
        last = now;
        node.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
        node.style.width = `${Math.round(right - left)}px`;
        node.style.height = `${Math.round(bottom - top)}px`;
      }
      return r;
    },
    remove() { node.remove(); },
  };
}

let shown: { ring: Ring; timer: number; watch: number } | null = null;

export function pointAt(find: () => Element | null): void {
  if (shown) { window.clearTimeout(shown.timer); window.clearInterval(shown.watch); shown.ring.remove(); }
  const ring = makeRing();
  const draw = (): void => { ring.over(find()); };
  draw();
  const watch = window.setInterval(draw, 100);
  const timer = window.setTimeout(() => { window.clearInterval(watch); ring.remove(); shown = null; }, SHOW_MS);
  shown = { ring, timer, watch };
}
