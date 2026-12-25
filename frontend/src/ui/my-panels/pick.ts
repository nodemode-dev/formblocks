import { api, type Colour } from '../../io/api';
import { catalogue } from '../../io/catalogue';
import { colourTable } from '../../io/lookup';
import { Dialog } from '../dialogs';
import { docStore } from '../doc-store';
import { el, patchList, q, setAttr, setClass, setHidden, setHtml, setText, setTitle } from '../dom';
import { ICON_SET } from '../icon-set';
import { icon } from '../icons';
import { searchPath } from '../palette/source';
import { createSwatch, fillSwatch } from '../palette/swatch';
import { Thumbs } from '../palette/thumbs';
import { readPage } from '../palette/types';
import { thumbnail } from '../side-panel';
import { S } from '../strings';
import { findEntries } from './entries';
import { MP } from './strings';

type Kind = 'commands' | 'parts' | 'colours' | 'icons';
interface Item { id: string; name: string; meta: string; icon?: string; why?: string; colour?: Colour }
export interface PickRequest { kind: Kind; has: (id: string) => boolean; toggle: (id: string) => void; once?: boolean; title?: string }

const MOST = 80;
const PART_PX = 96;
const FIRST_CATEGORY = 'Brick';
const TITLES: Record<Kind, string> = { commands: MP.add.buttons, parts: MP.add.parts, colours: MP.add.colours, icons: MP.panel.icon };
const ASKS: Record<Kind, string> = { commands: S.common.searchCommands, parts: MP.add.searchParts, colours: MP.add.searchColours, icons: MP.add.searchIcons };
const NOT_FOR_BUTTONS = new Set(['blank', 'more', 'grip', 'chevronLeft', 'chevronRight', 'chevronDown', 'chevronUp', 'minimize', 'maximize', 'restore', 'check', 'close']);
const ICON_ITEMS: Item[] = Object.keys(ICON_SET).filter((n) => !NOT_FOR_BUTTONS.has(n)).map((n) => ({ id: n, name: n.replace(/([A-Z0-9]+)/g, ' $1').toLowerCase(), meta: '', icon: n }));

class PickDialog extends Dialog {
  private readonly field = el<HTMLInputElement>('<input class="ui-input ui-palette-input" type="search" spellcheck="false" autocomplete="off">');
  private readonly list = el('<div class="mp-pick-list" role="listbox" aria-multiselectable="true"></div>');
  private readonly none = el(`<p class="ui-note mp-pick-none" hidden>${MP.add.none}</p>`);
  private readonly done = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${MP.panel.done}</button>`);
  private readonly thumbs: Thumbs;
  private now: PickRequest | null = null;
  private items: Item[] = [];
  private asked = 0;
  private timer = 0;

  constructor() {
    super('', 'mp-pick');
    const box = el('<div class="mp-pick-box"></div>');
    box.append(this.list, this.none);
    this.thumbs = new Thumbs(thumbnail, this.list);
    this.body.append(this.field, box);
    this.foot.append(this.done);
    this.done.addEventListener('click', () => this.close());
    this.field.addEventListener('input', () => {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => { void this.find(); }, this.now?.kind === 'parts' ? 160 : 0);
    });
    this.list.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[role="option"]')?.dataset.id;
      if (id !== undefined) this.press(id);
    });
    this.frame.addEventListener('keydown', (e) => this.keys(e));
    catalogue.onChange(() => { if (this.isOpen && this.now?.kind === 'commands') void this.find(); });
  }

  show(o: PickRequest): void {
    this.now = o;
    this.scrim.parentElement?.append(this.scrim);
    this.setTitle(o.title ?? TITLES[o.kind]);
    setAttr(this.field, 'placeholder', ASKS[o.kind]);
    setAttr(this.field, 'aria-label', ASKS[o.kind]);
    setAttr(this.list, 'aria-label', o.title ?? TITLES[o.kind]);
    setAttr(this.list, 'data-kind', o.kind);
    setHidden(this.foot, o.once === true);
    this.field.value = '';
    this.items = [];
    this.paint(false);
    this.list.scrollTop = 0;
    this.open(this.field);
    void this.find();
  }

  private press(id: string): void {
    if (!this.now) return;
    this.now.toggle(id);
    if (this.now.once) { this.close(); return; }
    this.paint();
  }

  private keys(e: KeyboardEvent): void {
    const options = Array.from(this.list.querySelectorAll<HTMLElement>('[role="option"]'));
    const at = options.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Enter' && document.activeElement === this.field) {
      e.preventDefault();
      const first = this.items[0];
      if (first && this.field.value.trim()) this.press(first.id);
      return;
    }
    const row = at >= 0 ? options.filter((o) => o.offsetTop === (options[at] as HTMLElement).offsetTop).length : 1;
    const by = { ArrowDown: row, ArrowUp: -row, ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (by === undefined || (at < 0 && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    if (at < 0) { options[0]?.focus(); return; }
    if (at + by < 0) { this.field.focus(); return; }
    options[Math.min(options.length - 1, at + by)]?.focus();
  }

  private async find(): Promise<void> {
    const o = this.now;
    if (!o) return;
    const mine = ++this.asked;
    const words = this.field.value.trim();
    let got: Item[] = [];
    try {
      got = await this.look(o.kind, words);
    } catch { got = []; }
    if (mine !== this.asked || this.now !== o) return;
    this.items = got;
    this.paint();
    this.list.scrollTop = 0;
  }

  private async look(kind: Kind, words: string): Promise<Item[]> {
    if (kind === 'commands') return findEntries(words, MOST).map((e) => ({ id: e.run, name: e.title, meta: [e.meta, e.keys].filter(Boolean).join(' · '), icon: e.icon, why: e.why }));
    const parts = words.toLowerCase().split(/\s+/).filter(Boolean);
    if (kind === 'icons') return ICON_ITEMS.filter((i) => parts.every((w) => i.name.includes(w)));
    if (kind === 'colours') {
      const { colours } = await colourTable();
      return colours.filter((c) => c.swatch !== false && c.code !== 16 && c.code !== 24 && parts.every((w) => `${c.label} ${c.code}`.toLowerCase().includes(w))).map((c) => ({ id: String(c.code), name: c.label, meta: String(c.code), colour: c }));
    }
    const ask = async (list: '' | 'favourites' | 'recent', category = ''): Promise<Item[]> => readPage(await api.get(searchPath({ text: words, category, list, printed: false }, 0, MOST))).hits.map((h) => ({ id: h.name, name: h.name, meta: h.description }));
    if (words) return ask('');
    const none = (): Item[] => [];
    const [loved, recent, bricks] = await Promise.all([ask('favourites').catch(none), ask('recent').catch(none), ask('', FIRST_CATEGORY).catch(none)]);
    const here = [...docStore.placements.values()].filter((p) => !p.use).map((p): Item => ({ id: p.part, name: p.part, meta: '' }));
    const seen = new Set<string>();
    return [...loved, ...recent, ...here, ...bricks].filter((h) => {
      const key = h.id.toLowerCase().replace(/\.dat$/, '');
      return !seen.has(key) && !!seen.add(key);
    }).map((h) => ({ ...h, id: h.id.replace(/\.dat$/i, ''), name: h.name.replace(/\.dat$/i, '') })).slice(0, MOST);
  }

  private paint(settled = true): void {
    const o = this.now;
    if (!o) return;
    patchList(this.list, this.items, {
      key: (i) => `${o.kind}/${i.id}`,
      create: (i) => this.make(o.kind, i),
      update: (n, i) => {
        const on = o.has(i.id);
        if (i.colour) fillSwatch(n, i.colour, on);
        setAttr(n, 'aria-selected', String(on));
        setClass(n, 'is-in', on);
        if (o.kind === 'commands') { setText(q(n, '.mp-pick-meta'), i.meta); setHtml(q(n, '.mp-pick-mark'), icon(on ? 'check' : 'add'), on ? 'check' : 'add'); }
      },
    });
    setHidden(this.none, !settled || this.items.length > 0 || !this.field.value.trim());
  }

  private make(kind: Kind, i: Item): HTMLElement {
    let n: HTMLElement;
    if (kind === 'colours') n = createSwatch();
    else if (kind === 'parts') {
      n = el('<button class="mp-part" type="button"><span class="mp-part-pic"><img alt="" draggable="false"></span><span class="mp-part-name"></span></button>');
      setText(q(n, '.mp-part-name'), i.name);
      this.thumbs.watch(n);
      this.thumbs.assign(n, i.name, PART_PX);
    } else if (kind === 'icons') n = el(`<button class="mp-pick-icon" type="button">${icon(i.icon ?? '')}</button>`);
    else {
      n = el(`<button class="mp-pick-row" type="button">${icon(i.icon ?? 'command')}<span class="mp-pick-name"></span><span class="mp-pick-meta"></span><span class="mp-pick-mark"></span></button>`);
      setText(q(n, '.mp-pick-name'), i.name);
    }
    n.setAttribute('role', 'option');
    n.tabIndex = -1;
    n.dataset.id = i.id;
    if (kind !== 'colours') {
      setTitle(n, i.why ?? [i.name, i.meta].filter(Boolean).join(' · '));
      if (kind !== 'commands') n.setAttribute('aria-label', [i.name, i.meta].filter(Boolean).join(', '));
    }
    return n;
  }
}

let dialog: PickDialog | null = null;

export function pickFrom(o: PickRequest): void {
  dialog ??= new PickDialog();
  dialog.show(o);
}

export const pickIcon = (now: string, take: (name: string) => void): void => pickFrom({ kind: 'icons', has: (id) => id === now, toggle: take, once: true });
