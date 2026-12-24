import { keyLabel } from './commands';
import { el, patchList, q, setText, setTitle } from './dom';
import { icon } from './icons';
import { barFloor, MENU_PAD, menuCap, MORE_PILL, moreHint, typeAhead } from './menu-fit';

export interface RowAction { id: string; label: string; icon: string; keys?: string; hint?: string; note?: string; enabled?: boolean; on?: boolean; stays?: boolean; rule?: boolean; run(): void }

export const rule = (id: string): RowAction => ({ id: `rule:${id}`, label: '', icon: '', enabled: false, rule: true, run: () => undefined });

const ITEM = '<button class="ui-menu-item" type="button" role="menuitem"><span class="ui-menu-icon"></span><span class="ui-menu-label"></span><span class="ui-menu-note"></span><span class="ui-menu-meta"></span><span class="ui-menu-switch" aria-hidden="true"><span class="ui-pp-knob"></span></span></button>';
const AGAIN_MS = 300;

let node: HTMLElement | null = null;
let back: HTMLElement | null = null;
let pressedAway: { from: HTMLElement | null; at: number } = { from: null, at: 0 };
let actions = new Map<string, RowAction>();
let wide = 0;
let place: () => void = () => undefined;

function menu(): HTMLElement {
  if (node) return node;
  const jump = typeAhead();
  node = el(`<div class="ui-menu ui-row-menu" role="menu" hidden><div class="ui-menu-list" role="none"></div>${MORE_PILL}</div>`);
  node.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('.ui-menu-item')?.dataset.key;
    const a = id ? actions.get(id) : undefined;
    if (!a || a.enabled === false) return;
    if (!a.stays) closeRowMenu(true);
    a.run();
  });
  node.addEventListener('keydown', (e) => {
    e.stopPropagation();
    const items = Array.from(node?.querySelectorAll<HTMLButtonElement>('.ui-menu-item:not(:disabled)') ?? []);
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step !== undefined) { e.preventDefault(); items[(at + step + items.length) % items.length]?.focus(); return; }
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); items[e.key === 'Home' ? 0 : items.length - 1]?.focus(); return; }
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeRowMenu(true); return; }
    if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); jump(items, at, e.key); }
  });
  const rows = q(node, '.ui-menu-list');
  rows.addEventListener('scroll', () => { if (node) moreHint(node, rows); }, { passive: true });
  node.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', () => closeRowMenu(false));
  window.addEventListener('resize', () => { if (window.innerWidth === wide) place(); else closeRowMenu(false); });
  node.addEventListener('focusout', (e) => {
    if (!node || node.contains(e.relatedTarget as Node | null)) return;
    if (!node.hidden) pressedAway = { from: back, at: performance.now() };
    closeRowMenu(false);
  });
  (document.getElementById('overlay-root') ?? document.body).appendChild(node);
  return node;
}

export function closeRowMenu(refocus: boolean): void {
  if (!node || node.hidden) return;
  node.hidden = true;
  if (refocus) back?.focus();
  if (back?.hasAttribute('aria-expanded')) back.setAttribute('aria-expanded', 'false');
  back = null;
}

function fillRows(box: HTMLElement, list: RowAction[]): void {
  actions = new Map(list.map((a) => [a.id, a]));
  box.classList.toggle('has-notes', list.some((a) => !!a.note));
  patchList(q(box, '.ui-menu-list'), list, {
    key: (a) => a.id,
    create: (a) => el(a.rule ? '<div class="ui-menu-sep" role="separator"></div>' : ITEM),
    update: (item, a) => {
      if (a.rule) return;
      const ic = q(item, '.ui-menu-icon');
      if (ic.dataset.icon !== a.icon) { ic.dataset.icon = a.icon; ic.innerHTML = icon(a.icon); }
      setText(q(item, '.ui-menu-label'), a.label);
      setText(q(item, '.ui-menu-note'), a.note ?? '');
      setText(q(item, '.ui-menu-meta'), keyLabel(a.keys));
      setTitle(item, a.hint ?? '');
      item.classList.toggle('is-switch', a.stays === true && a.on !== undefined);
      (item as HTMLButtonElement).disabled = a.enabled === false;
      item.setAttribute('role', a.on === undefined ? 'menuitem' : 'menuitemcheckbox');
      if (a.on === undefined) item.removeAttribute('aria-checked');
      else item.setAttribute('aria-checked', String(a.on));
      item.classList.toggle('is-on', a.on === true);
    },
  });
}

export function patchRowMenu(from: HTMLElement, list: () => RowAction[]): void {
  if (node && !node.hidden && back === from) fillRows(node, list());
}

export function openRowMenu(list: RowAction[], at: { x: number; y: number; above?: boolean; end?: boolean }, from: HTMLElement, label: string): void {
  if (from instanceof HTMLButtonElement && pressedAway.from === from && performance.now() - pressedAway.at < AGAIN_MS) { pressedAway.from = null; return; }
  if (back && back !== from) closeRowMenu(false);
  const box = menu();
  const rows = q(box, '.ui-menu-list');
  box.setAttribute('aria-label', label);
  fillRows(box, list);
  if (from.hasAttribute('aria-haspopup')) from.setAttribute('aria-expanded', 'true');
  back = from;
  wide = window.innerWidth;
  const first = from.getBoundingClientRect();
  place = (): void => {
    if (box.hidden) return;
    const now = from.getBoundingClientRect();
    const x = at.x + now.left - first.left;
    const y = at.y + now.top - first.top;
    const floor = barFloor();
    box.style.maxHeight = `${menuCap(floor)}px`;
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(v, high));
    const left = at.end || x + w > window.innerWidth - MENU_PAD ? x - w : x;
    const flip = !at.above && y + h > window.innerHeight - MENU_PAD && y - h >= floor;
    box.style.left = `${clamp(left, MENU_PAD, window.innerWidth - w - MENU_PAD)}px`;
    box.style.top = `${clamp(at.above || flip ? y - h : y, floor, window.innerHeight - h - MENU_PAD)}px`;
    moreHint(box, rows, true);
  };
  box.style.visibility = 'hidden';
  box.hidden = false;
  rows.scrollTop = 0;
  place();
  box.style.visibility = '';
  box.querySelector<HTMLButtonElement>('.ui-menu-item:not(:disabled)')?.focus({ preventScroll: true });
}
