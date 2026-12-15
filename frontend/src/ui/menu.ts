import { onShellMounted } from '../app';
import { catalogue, type CatalogueCommand } from '../io/catalogue';
import { commands, keyLabel, type WindowCommand } from './commands';
import { el, patchList, q, setAttr, setHidden, setHtml, setText, setTitle } from './dom';
import { icon } from './icons';
import { invoke } from './run';
import { S } from './strings';

interface Item { key: string; label: string; meta: string; icon: string; why: string; enabled: boolean; run: () => void }

const ITEM = '<button class="ui-menu-item" type="button" role="menuitem"><span class="ui-menu-icon"></span><span class="ui-menu-label"></span><span class="ui-menu-meta"></span></button>';

function fill(node: HTMLElement, item: Item): void {
  setHtml(q(node, '.ui-menu-icon'), icon(item.icon), item.icon);
  setText(q(node, '.ui-menu-label'), item.label);
  setText(q(node, '.ui-menu-meta'), item.meta);
  setTitle(node, item.why);
  (node as HTMLButtonElement).disabled = !item.enabled;
}

const fromEngine = (c: CatalogueCommand): Item => ({ key: c.name, label: c.params.length ? `${c.title}...` : c.title, meta: '', icon: 'command', why: c.summary, enabled: true, run: () => invoke(c) });
const fromWindow = (c: WindowCommand): Item => ({ key: c.id, label: c.title, meta: keyLabel(c.keys), icon: c.icon, why: c.summary, enabled: commands.enabled(c), run: () => { commands.run(c.id); } });

export const menuAreas = (): string[] => Object.values(S.group);

export function areaCommands(area: string): WindowCommand[] {
  const areas = menuAreas();
  return commands.all().filter((c) => c.group === area || (area === S.group.window && !areas.includes(c.group)));
}

onShellMounted(({ hosts }) => {
  const { menu, menubar } = hosts;
  const areas = menuAreas();
  menubar.innerHTML = areas.map((g, i) => `<button class="ui-menubar-item" type="button" role="menuitem" aria-haspopup="menu" aria-expanded="false" data-area="${i}">${g}</button>`).join('');
  const bar = areas.map((_g, i) => q<HTMLButtonElement>(menubar, `[data-area="${i}"]`));
  menu.innerHTML = `<div class="ui-menu-find"><input class="ui-input ui-menu-search" type="search" spellcheck="false" autocomplete="off" placeholder="${S.menuWords.search}" aria-label="${S.menuWords.search}"></div>`
    + areas.map((g, i) => `<section class="ui-menu-section" data-area="${i}"><div class="ui-menu-head">${g}</div><div class="ui-menu-group"></div><div class="ui-menu-sep"></div></section>`).join('')
    + `<section class="ui-menu-section" data-area="engine"><div class="ui-menu-head">${S.menuWords.engine}</div><div class="ui-menu-group" data-group="engine"></div><p class="ui-menu-empty">${S.menuWords.waiting}</p></section><p class="ui-menu-none" hidden>${S.menuWords.none}</p>`;
  const sections = areas.map((_g, i) => q(menu, `.ui-menu-section[data-area="${i}"]`));
  const engineSection = q(menu, '.ui-menu-section[data-area="engine"]');
  const engineGroup = q(menu, '[data-group="engine"]');
  const empty = q(menu, '.ui-menu-empty');
  const none = q(menu, '.ui-menu-none');
  const search = q<HTMLInputElement>(menu, '.ui-menu-search');
  const items = new Map<string, Item>();
  let area = -1;

  const paint = (): void => {
    const engine = catalogue.all().map(fromEngine);
    items.clear();
    for (const i of engine) items.set(`engine:${i.key}`, i);
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = (i: Item): boolean => words.every((w) => `${i.label} ${i.why} ${i.meta}`.toLowerCase().includes(w));
    let shown = 0;
    areas.forEach((g, n) => {
      const section = sections[n];
      if (!section) return;
      const own = areaCommands(g).map(fromWindow).filter((i) => !words.length || hit(i));
      for (const i of own) items.set(`window:${i.key}`, i);
      patchList(q(section, '.ui-menu-group'), own, { key: (i) => `window:${i.key}`, create: () => el(ITEM), update: fill });
      const on = own.length > 0 && (words.length > 0 || n === area);
      setHidden(section, !on);
      if (on) shown += own.length;
    });
    const found = engine.filter((i) => words.length > 0 && hit(i));
    patchList(engineGroup, found, { key: (i) => `engine:${i.key}`, create: () => el(ITEM), update: fill });
    setHidden(engineSection, found.length === 0);
    setHidden(empty, true);
    shown += found.length;
    setHidden(none, shown > 0);
  };

  const buttons = (): HTMLButtonElement[] => Array.from(menu.querySelectorAll<HTMLButtonElement>('.ui-menu-section:not([hidden]) .ui-menu-item:not(:disabled)'));

  const close = (refocus: boolean): void => {
    if (menu.hidden) return;
    const was = bar[area];
    setHidden(menu, true);
    for (const b of bar) setAttr(b, 'aria-expanded', 'false');
    area = -1;
    if (refocus) was?.focus();
  };

  const open = (n: number, focusFirst = true): void => {
    const b = bar[n];
    if (!b) return;
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    area = n;
    search.value = '';
    paint();
    for (const x of bar) setAttr(x, 'aria-expanded', String(x === b));
    const left = `${b.offsetLeft - menubar.scrollLeft}px`;
    const show = (): void => {
      if (area !== n) return;
      menu.style.left = left;
      setHidden(menu, false);
      if (focusFirst) buttons()[0]?.focus();
    };
    if (menu.hidden || menu.style.left === left) show();
    else {
      setHidden(menu, true);
      requestAnimationFrame(show);
    }
    void catalogue.refresh();
  };

  menubar.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.ui-menubar-item');
    if (!b) return;
    const n = Number(b.dataset.area);
    if (!menu.hidden && area === n) close(true);
    else open(n);
  });
  menubar.addEventListener('pointerover', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.ui-menubar-item');
    if (!b || menu.hidden) return;
    const n = Number(b.dataset.area);
    if (n !== area) open(n, false);
  });
  search.addEventListener('input', paint);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); buttons()[0]?.focus(); }
    if (e.key === 'Enter') {
      const first = buttons()[0];
      if (first) { e.preventDefault(); first.click(); }
    }
  });
  menu.addEventListener('click', (e) => {
    const node = (e.target as HTMLElement).closest<HTMLElement>('.ui-menu-item');
    const item = node?.dataset.key ? items.get(node.dataset.key) : undefined;
    if (!item?.enabled) return;
    close(false);
    item.run();
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.target !== search) {
      e.preventDefault();
      open((area + (e.key === 'ArrowRight' ? 1 : -1) + areas.length) % areas.length);
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (e.target === search) return;
    e.preventDefault();
    const list = buttons();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowUp' && at === 0) { search.focus(); return; }
    list[(at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target as Node) && !menubar.contains(e.target as Node)) close(false);
  });
  catalogue.onChange(() => { if (!menu.hidden) paint(); });
  paint();
});
