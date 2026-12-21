import { q, setClass } from './dom';

const MENU_SHARE = 0.75;
const TYPED_MS = 700;
export const MENU_PAD = 4;

export const menuCap = (top: number): number => Math.max(0, Math.min(Math.floor(window.innerHeight * MENU_SHARE), Math.floor(window.innerHeight - top - MENU_PAD)));

export const barFloor = (): number => {
  const r = document.querySelector('.ui-topbar')?.getBoundingClientRect();
  return r && r.height > 0 ? r.bottom + MENU_PAD : MENU_PAD;
};

export const MORE_PILL = '<div class="ui-menu-more" aria-hidden="true"><svg viewBox="0 0 12 8"><path d="M1.5 1.5 6 6l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>';

export function moreHint(panel: HTMLElement, list: HTMLElement, instant = false): void {
  const more = !panel.hidden && list.scrollHeight - list.clientHeight - list.scrollTop > 1;
  if (instant) setClass(panel, 'no-fade', true);
  setClass(panel, 'has-more', more);
  if (instant) { void getComputedStyle(panel.lastElementChild ?? panel).opacity; setClass(panel, 'no-fade', false); }
}

export function typeAhead(): (rows: HTMLElement[], at: number, letter: string) => void {
  let typed = '';
  let typedAt = 0;
  return (rows, at, letter) => {
    const now = performance.now();
    typed = (now - typedAt < TYPED_MS ? typed : '') + letter.toLowerCase();
    typedAt = now;
    const from = typed.length === 1 ? at + 1 : Math.max(0, at);
    for (let k = 0; k < rows.length; k += 1) {
      const row = rows[(from + k) % rows.length];
      if (row && q(row, '.ui-menu-label').textContent?.trim().toLowerCase().startsWith(typed)) { row.focus(); return; }
    }
  };
}
