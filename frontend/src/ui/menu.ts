import { onShellMounted } from '../app';
import { chordsOf, commands, keyLabel, type WindowCommand } from './commands';
import { anyDialogOpen } from './dialogs';
import { el, isMac, patchList, q, setAttr, setClass, setHidden, setHtml, setText, setTitle } from './dom';
import { icon } from './icons';
import { MENU_PAD, menuCap, MORE_PILL, moreHint, typeAhead } from './menu-fit';
import { arranged, menuAreas } from './menu-order';

interface Item { key: string; label: string; meta: string; icon: string; why: string; enabled: boolean; on?: boolean; rule?: boolean; fold?: string; inside?: boolean; run: () => void }

const ITEM = '<button class="ui-menu-item" type="button" role="menuitem"><span class="ui-menu-icon"></span><span class="ui-menu-label"></span><span class="ui-menu-meta"></span></button>';
const FOLD = `<button class="ui-menu-item ui-menu-fold" type="button" role="menuitem" aria-haspopup="true" aria-expanded="false"><span class="ui-menu-icon"></span><span class="ui-menu-label"></span><span class="ui-menu-turn">${icon('chevronRight')}</span></button>`;
const RULE = '<div class="ui-menu-sep" role="separator"></div>';

function fill(node: HTMLElement, item: Item): void {
  const glyph = item.on ? 'check' : item.icon;
  setHtml(q(node, '.ui-menu-icon'), icon(glyph), glyph);
  setText(q(node, '.ui-menu-label'), item.label);
  if (item.fold) return;
  setText(q(node, '.ui-menu-meta'), item.meta);
  setTitle(node, item.why);
  setClass(node, 'is-inside', item.inside === true);
  setClass(node, 'is-on', item.on === true);
  setAttr(node, 'role', item.on === undefined ? 'menuitem' : 'menuitemcheckbox');
  if (item.on !== undefined) setAttr(node, 'aria-checked', String(item.on));
  (node as HTMLButtonElement).disabled = !item.enabled;
}

const fromWindow = (c: WindowCommand): Item => ({ key: c.id, label: c.title, meta: keyLabel(c.keys), icon: c.icon, why: c.summary, enabled: commands.enabled(c), on: c.checked?.(), run: () => { commands.run(c.id); } });

const still = { label: '', meta: '', icon: '', why: '', enabled: false, run: () => undefined };

const itemsOf = (area: string, unfolded: Set<string>): Item[] => arranged(area).flatMap((row): Item[] => {
  if (row.kind === 'rule') return [{ ...still, key: `rule:${row.id}`, rule: true }];
  if (row.kind === 'command') return [fromWindow(row.cmd)];
  const head = { ...still, key: `fold:${row.id}`, label: row.name, icon: row.icon, enabled: true, fold: row.id };
  return unfolded.has(row.id) ? [head, ...row.rows.map((c) => ({ ...fromWindow(c), inside: true }))] : [head];
});

onShellMounted(({ hosts }) => {
  const { menu, menubar } = hosts;
  const areas = menuAreas();
  menubar.innerHTML = areas.map((g, i) => `<button class="ui-menubar-item" type="button" role="menuitem" aria-haspopup="menu" aria-expanded="false" data-area="${i}">${g}</button>`).join('');
  const bar = areas.map((_g, i) => q<HTMLButtonElement>(menubar, `[data-area="${i}"]`));
  menu.innerHTML = `<div class="ui-menu-list" role="none"></div>${MORE_PILL}`;
  const list = q(menu, '.ui-menu-list');
  const items = new Map<string, Item>();
  let area = -1;
  let wide = 0;
  let back: HTMLElement | null = null;
  const hold = (): void => {
    const at = document.activeElement;
    if (at instanceof HTMLElement && at !== document.body && !menubar.contains(at) && !menu.contains(at)) back = at;
  };

  const unfolded = new Set<string>();
  const paint = (): void => {
    const own = itemsOf(areas[area] ?? '', unfolded);
    items.clear();
    for (const i of own) if (!i.rule) items.set(i.key, i);
    patchList(list, own, { key: (i) => i.key, create: (i) => el(i.rule ? RULE : i.fold ? FOLD : ITEM), update: (node, i) => { if (!i.rule) fill(node, i); if (i.fold) setAttr(node, 'aria-expanded', String(unfolded.has(i.fold))); } });
  };
  const fold = (node: HTMLElement, id: string, show: boolean): void => {
    if (unfolded.has(id) === show) return;
    if (show) unfolded.add(id); else unfolded.delete(id);
    paint();
    let last: Element | null = null;
    for (let n = node.nextElementSibling; n?.classList.contains('is-inside'); n = n.nextElementSibling) last = n;
    if (show) last?.scrollIntoView({ block: 'nearest' });
    node.scrollIntoView({ block: 'nearest' });
    moreHint(menu, list, true);
  };

  const buttons = (): HTMLButtonElement[] => Array.from(list.querySelectorAll<HTMLButtonElement>('.ui-menu-item:not(:disabled)'));

  const close = (refocus: boolean): void => {
    if (menu.hidden) return;
    setHidden(menu, true);
    for (const b of bar) setAttr(b, 'aria-expanded', 'false');
    area = -1;
    if (refocus && back?.isConnected) back.focus();
    back = null;
  };

  const open = (n: number, focusFirst = true): void => {
    const b = bar[n];
    if (!b) return;
    hold();
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    area = n;
    wide = window.innerWidth;
    unfolded.clear();
    paint();
    for (const x of bar) setAttr(x, 'aria-expanded', String(x === b));
    menu.style.visibility = 'hidden';
    setHidden(menu, false);
    const wrap = menubar.getBoundingClientRect().left;
    const at = b.getBoundingClientRect();
    menu.style.left = `${Math.max(MENU_PAD, Math.min(at.left, window.innerWidth - menu.offsetWidth - MENU_PAD)) - wrap}px`;
    menu.style.maxHeight = `${menuCap(at.bottom + MENU_PAD)}px`;
    list.scrollTop = 0;
    moreHint(menu, list, true);
    menu.style.visibility = '';
    if (focusFirst) buttons()[0]?.focus({ preventScroll: true });
  };

  bar.forEach((b, n) => {
    const flip = (keyboard: boolean): void => { if (!menu.hidden && area === n) close(keyboard); else open(n, keyboard); };
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      e.preventDefault();
      flip(false);
    });
    b.addEventListener('click', (e) => { if (e.detail === 0 || (e as PointerEvent).pointerType === 'touch') flip(e.detail === 0); });
    b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch' && !menu.hidden && area !== n) open(n, false); });
  });
  list.addEventListener('scroll', () => moreHint(menu, list), { passive: true });
  menu.addEventListener('click', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.ui-menu-item');
    const item = node?.dataset.key ? items.get(node.dataset.key) : undefined;
    if (!node || !item?.enabled) return;
    if (item.fold) { fold(node, item.fold, !unfolded.has(item.fold)); return; }
    close(false);
    item.run();
  });
  let altLone = false;
  const jump = typeAhead();
  const initial = (b: HTMLElement): string => (b.textContent ?? '').trim().charAt(0).toLowerCase();
  const shownBar = (): boolean => bar[0]?.offsetParent !== null;
  const step = (rows: HTMLElement[], from: number, by: number): void => rows[(from + by + rows.length) % rows.length]?.focus();
  const openFor = (letter: string): boolean => {
    const n = bar.findIndex((b) => initial(b) === letter);
    if (n >= 0) open(n);
    return n >= 0;
  };
  const taken = (letter: string): boolean => commands.all().some((c) => chordsOf(c).includes(`Alt+${letter}`));
  const barKey = (e: KeyboardEvent): boolean => {
    if (anyDialogOpen() || e.ctrlKey || e.metaKey || !shownBar()) return false;
    const at = bar.indexOf(document.activeElement as HTMLButtonElement);
    if (at >= 0 && !e.altKey && !e.shiftKey) {
      if (e.key === 'ArrowRight') step(bar, at, 1);
      else if (e.key === 'ArrowLeft') step(bar, at, -1);
      else if (e.key === 'Home') step(bar, 0, 0);
      else if (e.key === 'End') step(bar, -1, 0);
      else if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) open(at);
      else if (e.key === 'Escape') { if (back?.isConnected) back.focus(); else bar[at]?.blur(); back = null; }
      else return e.key.length === 1 && /\S/.test(e.key) && openFor(e.key.toLowerCase());
      return true;
    }
    if (e.key === 'F10' && !e.altKey && !e.shiftKey) { open(0); return true; }
    const letter = /^Key([A-Z])$/.exec(e.code)?.[1];
    return e.altKey && !e.shiftKey && !isMac && !!letter && !taken(letter) && openFor(letter.toLowerCase());
  };
  const menuKey = (e: KeyboardEvent): boolean => {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const rows = buttons();
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    const head = rows.slice(0, at + 1).reverse().find((r) => !r.classList.contains('is-inside'));
    const id = head ? items.get(head.dataset.key ?? '')?.fold : undefined;
    const [into, out] = document.documentElement.dir === 'rtl' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    if (head && id && e.key === into && !unfolded.has(id)) { fold(head, id, true); return true; }
    if (head && id && e.key === out && unfolded.has(id)) { fold(head, id, false); head.focus(); return true; }
    if (e.key === 'Escape' || e.key === 'Tab') close(true);
    else if (e.key === 'ArrowDown') step(rows, at, 1);
    else if (e.key === 'ArrowUp') step(rows, at < 0 ? 0 : at, -1);
    else if (e.key === 'Home') step(rows, 0, 0);
    else if (e.key === 'End') step(rows, -1, 0);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') open((area + (e.key === 'ArrowRight' ? 1 : areas.length - 1)) % areas.length);
    else if ((e.key === 'Enter' || e.key === ' ') && at >= 0) rows[at]?.click();
    else if (e.key.length === 1 && /\S/.test(e.key) && !e.shiftKey) jump(rows, at, e.key);
    else return false;
    return true;
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Alt') {
      altLone = !e.repeat && !isMac && menu.hidden && !anyDialogOpen() && !e.ctrlKey && !e.metaKey && !e.shiftKey && shownBar();
      setClass(document.documentElement, 'is-menu-mnemonics', altLone);
      return;
    }
    altLone = false;
    if (!(menu.hidden ? barKey(e) : menuKey(e))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  document.addEventListener('keyup', (e) => {
    if (e.key !== 'Alt') return;
    setClass(document.documentElement, 'is-menu-mnemonics', false);
    if (!altLone || !menu.hidden || anyDialogOpen()) return;
    altLone = false;
    e.preventDefault();
    hold();
    bar[0]?.focus();
  }, true);
  document.addEventListener('pointerdown', (e) => {
    altLone = false;
    if (!menu.hidden && !menu.contains(e.target as Node) && !menubar.contains(e.target as Node)) close(false);
  }, true);
  window.addEventListener('resize', () => {
    const b = bar[area];
    if (!b || window.innerWidth !== wide) { close(false); return; }
    menu.style.maxHeight = `${menuCap(b.getBoundingClientRect().bottom + MENU_PAD)}px`;
    moreHint(menu, list, true);
  });
  window.addEventListener('blur', () => {
    close(false);
    altLone = false;
    setClass(document.documentElement, 'is-menu-mnemonics', false);
  });
});
