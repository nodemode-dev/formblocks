import { holding, onPick } from './placing';
import { setAttr, setClass } from './dom';
import { onShellMounted } from './shell';
import { isField } from './typing';
import { onDrawer, onWorkspace, openDrawer, showSide, sideHost, sidesAreDrawers, workspace } from './workspaces';

const PHONE = window.matchMedia('(max-width: 599px)');
const START = 10;
const FAR = 56;
const TAP_MOVE = 8;
const TAP_MS = 500;
const KEEPS = '.ui-parts, .ui-right, .ui-ws-left, .ui-ws-right, .ui-ws-sides, .ui-topbar, .ui-ws-foot, .ui-rail, .ui-status, .fb-touchkeys, .fb-stick';

type Way = 'x' | 'y';
interface Pull { id: number; x: number; y: number; at: Element; way: Way | null; by: number }

const phone = (): boolean => PHONE.matches || document.documentElement.dataset.form === 'phone';

function rolls(from: Element, host: Element, way: Way, by: number): boolean {
  for (let n: Element | null = from; n && n !== host.parentElement; n = n.parentElement) {
    if (n instanceof HTMLInputElement && n.type === 'range') return true;
    const css = getComputedStyle(n);
    if (way === 'x' && /auto|scroll/.test(css.overflowX) && n.scrollWidth > n.clientWidth + 1) return true;
    if (way === 'y' && /auto|scroll/.test(css.overflowY) && n.scrollHeight > n.clientHeight + 1 && (by < 0 || n.scrollTop > 0)) return true;
  }
  return false;
}

onShellMounted(({ hosts: { root, viewport } }) => {
  const host = (): HTMLElement | undefined => { const side = openDrawer(); return side ? sideHost(workspace(), side) : undefined; };
  const tall = (on: boolean): void => setAttr(root, 'data-sheet', on ? 'tall' : 'low');
  tall(false);

  const edge = (): void => { root.style.setProperty('--edge-left', workspace() === 'manual' ? '0px' : `${viewport.offsetLeft}px`); };
  new ResizeObserver(edge).observe(viewport);
  onWorkspace(edge);
  edge();
  onDrawer(() => { if (!openDrawer()) tall(false); });

  onPick((part) => { if (part && phone() && openDrawer()) showSide(''); });
  root.addEventListener('focusin', (e) => { if (PHONE.matches && isField(e.target) && host()?.contains(e.target)) tall(true); });

  let tap: { id: number; x: number; y: number; t: number } | null = null;
  document.addEventListener('pointerdown', (e) => {
    tap = null;
    const at = e.target as Element;
    if (!openDrawer() || !sidesAreDrawers() || !root.contains(at) || at.closest(KEEPS) || (holding() && !phone())) return;
    tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
  }, true);
  document.addEventListener('pointerup', (e) => {
    const from = tap;
    tap = null;
    if (from?.id === e.pointerId && e.timeStamp - from.t < TAP_MS && Math.hypot(e.clientX - from.x, e.clientY - from.y) < TAP_MOVE) showSide('');
  }, true);

  let pull: Pull | null = null;
  const settle = (node: HTMLElement | undefined): void => {
    if (!node) return;
    setClass(node, 'is-pulled', false);
    node.style.removeProperty('--pull');
  };
  root.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    const own = host();
    const at = e.target as Element;
    pull = t && e.touches.length === 1 && own?.contains(at) ? { id: t.identifier, x: t.clientX, y: t.clientY, at, way: null, by: 0 } : null;
  }, { passive: true });
  root.addEventListener('touchmove', (e) => {
    const own = host();
    const t = Array.from(e.touches).find((x) => x.identifier === pull?.id);
    if (!pull || !own || !t || document.documentElement.classList.contains('is-moving-panel')) return;
    const dx = t.clientX - pull.x, dy = t.clientY - pull.y;
    const way: Way = PHONE.matches ? 'y' : 'x';
    const along = way === 'y' ? dy : dx;
    if (!pull.way) {
      if (Math.hypot(dx, dy) < START) return;
      if (Math.abs(along) < 1.4 * Math.abs(way === 'y' ? dx : dy) || rolls(pull.at, own, way, along)) { pull = null; return; }
      pull.way = way;
      setClass(own, 'is-pulled', true);
    }
    const toEnd = (openDrawer() === 'left') === (getComputedStyle(root).direction !== 'rtl') ? -1 : 1;
    pull.by = way === 'y' ? along : along * toEnd;
    const shown = way === 'y' ? Math.max(0, along) : toEnd * Math.max(0, pull.by);
    own.style.setProperty('--pull', `${Math.round(shown)}px`);
  }, { passive: true });
  const end = (): void => {
    const p = pull;
    pull = null;
    if (!p?.way) return;
    settle(host());
    if (p.way === 'y' && p.by < -FAR / 2) { tall(true); return; }
    if (p.by <= FAR) return;
    if (p.way === 'y' && root.dataset.sheet === 'tall' && p.by < root.clientHeight / 3) tall(false);
    else showSide('');
  };
  root.addEventListener('touchend', end);
  root.addEventListener('touchcancel', () => { pull = null; settle(host()); });
});
