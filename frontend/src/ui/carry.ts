import { cancelPick, dropCarried, heldPick, onPick, pickUp } from './placing';
import { setClass } from './dom';
import { appContext } from './shell';
import './../styles/carry.css';

/** A place a carried part can be let go on besides the view. */
export interface CarryZone {
  node: HTMLElement;
  over(at: Element | null, part: string): boolean;
  drop(at: Element | null, part: string): void;
}

const zones = new Set<CarryZone>();
let press: { mouse: boolean; x: number; y: number } | null = null;
let ending: (() => void) | null = null;

window.addEventListener('pointerdown', (e) => { press = { mouse: e.pointerType !== 'touch', x: e.clientX, y: e.clientY }; }, true);

export function carryZone(zone: CarryZone): () => void {
  zones.add(zone);
  return () => { zones.delete(zone); };
}

function chip(from: HTMLElement): HTMLElement {
  const node = document.createElement('div');
  node.className = 'ui-carry';
  const picture = from.querySelector('img');
  if (picture?.src && !picture.hidden) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = picture.src;
    node.append(img);
  }
  return node;
}

/** Carries a part from a list with the mouse, held by the placing code all the way, so the turning keys work before it is let go. */
export function carry(part: string, from: HTMLElement, own?: CarryZone): boolean {
  if (!press?.mouse || ending) return false;
  const view = appContext()?.hosts.viewport;
  if (!view) return false;
  pickUp(part);
  const token = heldPick()?.part;
  if (!token) return false;
  const node = chip(from);
  const root = document.documentElement;
  document.body.append(node);
  setClass(root, 'is-carrying', true);
  let zone: CarryZone | null = null;
  const inView = (at: Element | null): boolean => at !== null && at.classList.contains('fb-view-canvas') && view.contains(at);
  const place = (x: number, y: number): void => {
    const at = document.elementFromPoint(x, y);
    node.style.transform = `translate(${x}px, ${y}px)`;
    setClass(node, 'is-off', inView(at));
    const next = at ? [...(own ? [own] : []), ...zones].find((z) => z.node.contains(at)) ?? null : null;
    if (zone && zone !== next) zone.over(null, part);
    zone = next;
    zone?.over(at, part);
  };
  const move = (e: PointerEvent): void => place(e.clientX, e.clientY);
  const up = (e: PointerEvent): void => {
    const at = document.elementFromPoint(e.clientX, e.clientY);
    const target = zone;
    finish();
    if (inView(at)) { void dropCarried(); return; }
    if (target && at && target.over(at, part)) target.drop(at, part);
    target?.over(null, part);
    cancelPick();
  };
  const lost = (): void => { finish(); cancelPick(); };
  const swallow = (e: Event): void => { e.stopPropagation(); e.preventDefault(); };
  const finish = (): void => {
    ending = null;
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', lost, true);
    window.removeEventListener('blur', lost);
    window.addEventListener('click', swallow, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener('click', swallow, true), 0);
    zone?.over(null, part);
    setClass(root, 'is-carrying', false);
    node.remove();
  };
  ending = finish;
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', lost, true);
  window.addEventListener('blur', lost);
  place(press.x, press.y);
  return true;
}

onPick((part) => { if (part === null) ending?.(); });
