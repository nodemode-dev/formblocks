import { keyLabel } from './commands';
import { el, patchList, q, setText, setTitle } from './dom';
import { icon } from './icons';

export interface RowAction { id: string; label: string; icon: string; keys?: string; hint?: string; enabled?: boolean; on?: boolean; run(): void }

const ITEM = '<button class="ui-menu-item" type="button" role="menuitem"><span class="ui-menu-icon"></span><span class="ui-menu-label"></span><span class="ui-menu-meta"></span></button>';

let node: HTMLElement | null = null;
let back: HTMLElement | null = null;
let actions = new Map<string, RowAction>();

function menu(): HTMLElement {
  if (node) return node;
  node = el('<div class="ui-menu ui-row-menu" role="menu" hidden></div>');
  node.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('.ui-menu-item')?.dataset.key;
    const a = id ? actions.get(id) : undefined;
    if (!a || a.enabled === false) return;
    closeRowMenu(true);
    a.run();
  });
  node.addEventListener('keydown', (e) => {
    e.stopPropagation();
    const items = Array.from(node?.querySelectorAll<HTMLButtonElement>('.ui-menu-item:not(:disabled)') ?? []);
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step !== undefined) { e.preventDefault(); items[(at + step + items.length) % items.length]?.focus(); return; }
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); items[e.key === 'Home' ? 0 : items.length - 1]?.focus(); return; }
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeRowMenu(true); }
  });
  node.addEventListener('focusout', (e) => { if (node && !node.contains(e.relatedTarget as Node | null)) closeRowMenu(false); });
  (document.getElementById('overlay-root') ?? document.body).appendChild(node);
  return node;
}

export function closeRowMenu(refocus: boolean): void {
  if (!node || node.hidden) return;
  node.hidden = true;
  if (refocus) back?.focus();
  back = null;
}

export function openRowMenu(list: RowAction[], at: { x: number; y: number; above?: boolean }, from: HTMLElement, label: string): void {
  const box = menu();
  actions = new Map(list.map((a) => [a.id, a]));
  box.setAttribute('aria-label', label);
  patchList(box, list, {
    key: (a) => a.id,
    create: () => el(ITEM),
    update: (item, a) => {
      const ic = q(item, '.ui-menu-icon');
      if (ic.dataset.icon !== a.icon) { ic.dataset.icon = a.icon; ic.innerHTML = icon(a.icon); }
      setText(q(item, '.ui-menu-label'), a.label);
      setText(q(item, '.ui-menu-meta'), keyLabel(a.keys));
      setTitle(item, a.hint ?? '');
      (item as HTMLButtonElement).disabled = a.enabled === false;
      item.setAttribute('role', a.on === undefined ? 'menuitem' : 'menuitemcheckbox');
      if (a.on === undefined) item.removeAttribute('aria-checked');
      else item.setAttribute('aria-checked', String(a.on));
      item.classList.toggle('is-on', a.on === true);
    },
  });
  back = from;
  box.hidden = false;
  const w = box.offsetWidth;
  const h = box.offsetHeight;
  box.style.left = `${Math.max(0, Math.min(at.x, window.innerWidth - w))}px`;
  box.style.top = `${Math.max(0, Math.min(at.above ? at.y - h : at.y, window.innerHeight - h))}px`;
  box.querySelector<HTMLButtonElement>('.ui-menu-item:not(:disabled)')?.focus();
}
