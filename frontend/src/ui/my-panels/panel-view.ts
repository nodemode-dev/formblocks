import { catalogue } from '../../io/catalogue';
import { askPart, colourOf, colourTable, onColours, partInfo } from '../../io/lookup';
import { carry, carryZone } from '../carry';
import { chooseColour } from '../colours-host';
import { commands } from '../commands';
import { currentColour, onCurrentColour } from '../current-colour';
import { docStore } from '../doc-store';
import { el, patchList, q, setAttr, setClass, setHidden, setHtml, setText, setTitle } from '../dom';
import { icon } from '../icons';
import { onNotice } from '../notice';
import { createSwatch, fillSwatch } from '../palette/swatch';
import { Thumbs } from '../palette/thumbs';
import { PART_DRAG_TYPE } from '../palette/tile';
import { emptyState, segmented } from '../panel-parts';
import { heldPart, onPick, pick } from '../placing';
import { roving, settleRoving } from '../roving';
import { openRowMenu, rule, type RowAction } from '../row-menu';
import { thumbnail } from '../side-panel';
import { fill } from '../strings';
import { W } from '../workspace-strings';
import { askText } from './ask';
import { buttonFor, entryOf } from './entries';
import { pickFrom, pickIcon } from './pick';
import { sortable } from './sortable';
import { BUTTONS_MOST, NAME_MOST, NOTE_MOST, TILES_MOST, type Button, type Look, type MyPanel } from './store';
import { MP } from './strings';

const T = MP.panel;
const PART_PX = 96;
type Kind = 'buttons' | 'parts' | 'colours';
interface Source { get(): MyPanel | undefined; set(change: Partial<MyPanel>): void; remove(): void }

export class PanelView {
  private readonly node: HTMLElement;
  private readonly lists: Record<Kind, HTMLElement>;
  private readonly name: HTMLInputElement;
  private readonly glyph: HTMLButtonElement;
  private readonly look: ReturnType<typeof segmented<Look>>;
  private readonly note: HTMLElement;
  private readonly text: HTMLTextAreaElement;
  private readonly say: HTMLElement;
  private readonly toggle: HTMLButtonElement;
  private readonly thumbs: Thumbs;
  private editing = false;
  private queued = false;

  constructor(host: HTMLElement, id: string, private readonly from: Source) {
    const section = (kind: Kind, title: string, add: string): string => `<section class="mp-sec" data-kind="${kind}"><h3 class="mp-title mp-only-edit">${title}</h3><div class="mp-tiles" data-kind="${kind}" role="group" aria-label="${title}"></div><button class="ui-btn mp-add mp-only-edit" type="button" data-add="${kind}">${icon('add')}<span>${add}</span></button></section>`;
    this.node = el([
      `<div class="mp-panel" data-edit="no" data-id="${id}"><div class="ui-pp-scroll mp-scroll">`,
      `<div class="mp-setup mp-only-edit"><button class="ui-icon-btn mp-glyph" type="button" title="${T.icon}" aria-label="${T.icon}"></button><input class="ui-input mp-name" type="text" maxlength="${NAME_MOST}" spellcheck="false" autocomplete="off" aria-label="${T.name}" placeholder="${T.name}"></div>`,
      `<p class="ui-note mp-hint mp-only-edit">${T.hint}</p>`,
      '<div class="mp-empty"></div>',
      section('buttons', T.buttons, MP.add.buttons),
      section('parts', T.parts, MP.add.parts),
      section('colours', T.colours, MP.add.colours),
      `<section class="mp-sec" data-kind="note"><h3 class="mp-title mp-only-edit">${T.note}</h3><p class="mp-note" data-no-i18n></p><textarea class="ui-input mp-text mp-only-edit" rows="3" maxlength="${NOTE_MOST}" aria-label="${T.note}" placeholder="${T.noteHint}"></textarea></section>`,
      `<div class="mp-foot"><button class="ui-btn mp-delete mp-only-edit" type="button">${icon('delete')}<span>${T.remove}</span></button><button class="ui-btn mp-toggle" type="button"></button></div>`,
      '</div><span class="ui-pp-say" role="status"></span></div>',
    ].join(''));
    const tiles = (kind: Kind): HTMLElement => q(this.node, `.mp-tiles[data-kind="${kind}"]`);
    this.lists = { buttons: tiles('buttons'), parts: tiles('parts'), colours: tiles('colours') };
    this.name = q(this.node, '.mp-name');
    this.glyph = q(this.node, '.mp-glyph');
    this.note = q(this.node, '.mp-note');
    this.text = q(this.node, '.mp-text');
    this.say = q(this.node, '.ui-pp-say');
    this.toggle = q(this.node, '.mp-toggle');
    this.look = segmented<Look>({ label: T.look, value: 'names', options: (['icons', 'names', 'large'] as const).map((v) => ({ value: v, label: T.looks[v] })), onChange: (v) => from.set({ look: v }) });
    this.look.node.classList.add('mp-look', 'mp-only-edit');
    q(this.node, '[data-kind="buttons"] .mp-title').after(this.look.node);
    q(this.node, '.mp-empty').append(emptyState({ icon: 'customPanel', text: T.empty, action: { label: T.editShort, icon: 'rename', run: () => this.edit(true) } }));
    this.thumbs = new Thumbs(thumbnail, q(this.node, '.mp-scroll'));
    host.append(this.node);
    this.bind();
    this.paint();
  }

  private bind(): void {
    const { from } = this;
    this.glyph.addEventListener('click', () => pickIcon(from.get()?.icon ?? '', (name) => from.set({ icon: name })));
    this.name.addEventListener('input', () => { const v = this.name.value.replace(/\s+/g, ' ').trim(); if (v) from.set({ name: v }); });
    this.name.addEventListener('blur', () => { this.name.value = from.get()?.name ?? ''; });
    this.name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.name.blur(); } });
    this.text.addEventListener('input', () => { this.grow(); from.set({ note: this.text.value }); });
    this.toggle.addEventListener('click', () => this.edit(!this.editing));
    q(this.node, '.mp-delete').addEventListener('click', () => from.remove());
    this.node.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.editing || e.defaultPrevented || document.documentElement.classList.contains('is-sorting')) return;
      e.preventDefault();
      this.edit(false);
    });
    for (const b of this.node.querySelectorAll<HTMLElement>('[data-add]')) b.addEventListener('click', () => this.add(b.dataset.add as Kind));
    for (const kind of ['buttons', 'parts', 'colours'] as const) this.bindList(kind);
    this.node.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types.includes(PART_DRAG_TYPE) || this.node.classList.contains('is-giving')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setClass(this.node, 'is-over', true);
    });
    this.node.addEventListener('dragleave', (e) => { if (!this.node.contains(e.relatedTarget as Node | null)) setClass(this.node, 'is-over', false); });
    this.node.addEventListener('drop', (e) => {
      const part = e.dataTransfer?.getData(PART_DRAG_TYPE);
      setClass(this.node, 'is-over', false);
      if (!part || !from.get()) return;
      e.preventDefault();
      e.stopPropagation();
      take(part);
    });
    const take = (part: string): void => {
      const p = from.get();
      if (p && !p.parts.includes(part) && p.parts.length < TILES_MOST) from.set({ parts: [...p.parts, part] });
    };
    carryZone({
      node: this.node,
      over: (at, part) => {
        const open = at !== null && !from.get()?.parts.includes(part);
        setClass(this.node, 'is-over', open);
        return open;
      },
      drop: (_at, part) => take(part),
    });
    onNotice(this.later);
    commands.onKeys(this.later);
    docStore.onChange(this.later);
    onCurrentColour(this.later);
    onPick(this.later);
    onColours(this.later);
    catalogue.onChange(this.later);
    for (const type of ['keyup', 'pointerup'] as const) document.addEventListener(type, this.later, true);
  }

  private bindList(kind: Kind): void {
    const list = this.lists[kind];
    roving(list, () => this.tiles(kind), () => undefined);
    list.addEventListener('click', (e) => {
      const tile = (e.target as HTMLElement).closest<HTMLElement>('.mp-tile');
      if (!tile) return;
      if (this.editing) this.menu(kind, tile);
      else this.use(kind, tile.dataset.id ?? '');
    });
    list.addEventListener('contextmenu', (e) => {
      const tile = (e.target as HTMLElement).closest<HTMLElement>('.mp-tile');
      if (!tile) return;
      e.preventDefault();
      e.stopPropagation();
      this.menu(kind, tile, e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : undefined);
    });
    list.addEventListener('keydown', (e) => {
      const tile = (e.target as HTMLElement).closest<HTMLElement>('.mp-tile');
      if (!tile || !this.editing) return;
      const rtl = getComputedStyle(list).direction === 'rtl' ? -1 : 1;
      const by = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -rtl, ArrowRight: rtl }[e.key];
      if (e.key === 'Delete') this.drop(kind, tile);
      else if (by && e.altKey) this.move(kind, tile, by);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    list.addEventListener('dragstart', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('.mp-tile')?.dataset.id;
      if (kind !== 'parts' || this.editing || !id || !e.dataTransfer || carry(id, e.target as HTMLElement)) { e.preventDefault(); return; }
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData(PART_DRAG_TYPE, id);
      this.node.classList.add('is-giving');
    });
    list.addEventListener('dragend', () => this.node.classList.remove('is-giving'));
    sortable(list, { lists: () => [list], item: '.mp-tile', active: () => this.editing, onDrop: () => this.keepOrder(kind) });
  }

  private readonly later = (): void => {
    if (this.queued) return;
    this.queued = true;
    requestAnimationFrame(() => {
      this.queued = false;
      if (this.node.offsetParent && !document.documentElement.classList.contains('is-sorting')) this.paint();
    });
  };

  private tiles(kind: Kind): HTMLElement[] { return Array.from(this.lists[kind].children) as HTMLElement[]; }

  private ids(p: MyPanel, kind: Kind): string[] { return kind === 'buttons' ? p.buttons.map((b) => b.run) : kind === 'parts' ? p.parts : p.colours.map(String); }

  private setIds(kind: Kind, ids: string[]): void {
    const p = this.from.get();
    if (!p) return;
    if (kind === 'parts') this.from.set({ parts: ids });
    else if (kind === 'colours') this.from.set({ colours: ids.map(Number) });
    else this.from.set({ buttons: ids.flatMap((id) => p.buttons.find((b) => b.run === id) ?? []) });
  }

  private keepOrder(kind: Kind): void {
    const p = this.from.get();
    if (!p) return;
    const shown = this.tiles(kind).map((n) => n.dataset.id ?? '');
    this.setIds(kind, [...shown, ...this.ids(p, kind).filter((id) => !shown.includes(id))]);
  }

  private move(kind: Kind, tile: HTMLElement, by: number): void {
    const p = this.from.get();
    if (!p) return;
    const ids = [...this.ids(p, kind)];
    const at = ids.indexOf(tile.dataset.id ?? '');
    const to = at + by;
    if (at < 0 || to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ...ids.splice(at, 1));
    this.setIds(kind, ids);
    tile.focus();
    setText(this.say, fill(W.part.moved, { name: tile.getAttribute('aria-label') ?? '', n: to + 1, of: ids.length }));
  }

  private drop(kind: Kind, tile: HTMLElement): void {
    const p = this.from.get();
    if (!p) return;
    const next = (tile.nextElementSibling ?? tile.previousElementSibling) as HTMLElement | null;
    this.setIds(kind, this.ids(p, kind).filter((id) => id !== tile.dataset.id));
    (next ?? q<HTMLElement>(this.node, `[data-add="${kind}"]`)).focus();
  }

  private use(kind: Kind, id: string): void {
    if (kind === 'colours') { chooseColour(Number(id)); return; }
    if (kind === 'parts') { pick(id); return; }
    const e = entryOf(id);
    if (e?.enabled) e.go();
  }

  private menu(kind: Kind, tile: HTMLElement, at?: { x: number; y: number }): void {
    const p = this.from.get();
    const id = tile.dataset.id ?? '';
    if (!p) return;
    const ids = this.ids(p, kind);
    const n = ids.indexOf(id);
    const change = (more: Partial<Button>): void => { const now = this.from.get(); if (now) this.from.set({ buttons: now.buttons.map((b) => (b.run === id ? { ...b, ...more } : b)) }); };
    const list: RowAction[] = [];
    if (kind === 'buttons') {
      const name = tile.getAttribute('aria-label') ?? '';
      list.push(
        { id: 'rename', label: MP.item.rename, icon: 'rename', run: () => { void askText({ title: MP.item.rename, label: T.name, button: MP.item.rename, value: name, most: NAME_MOST }).then((v) => { if (v) change({ name: v }); }); } },
        { id: 'icon', label: T.icon, icon: 'picture', run: () => pickIcon(tile.dataset.icon ?? '', (glyph) => change({ icon: glyph })) },
      );
    }
    list.push(
      { id: 'back', label: MP.item.back, icon: 'chevronLeft', enabled: n > 0, run: () => this.move(kind, tile, -1) },
      { id: 'on', label: MP.item.on, icon: 'chevronRight', enabled: n < ids.length - 1, run: () => this.move(kind, tile, 1) },
      { id: 'remove', label: MP.item.remove, icon: 'delete', run: () => this.drop(kind, tile) },
    );
    if (!this.editing) list.push(rule('edit'), { id: 'edit', label: T.edit, icon: 'rename', run: () => this.edit(true) });
    const r = tile.getBoundingClientRect();
    openRowMenu(list, at ?? { x: r.left, y: r.bottom + 4 }, tile, tile.getAttribute('aria-label') ?? '');
  }

  private add(kind: Kind): void {
    const has = (id: string): boolean => { const p = this.from.get(); return !!p && this.ids(p, kind).includes(id); };
    const most = kind === 'buttons' ? BUTTONS_MOST : TILES_MOST;
    pickFrom({
      kind: kind === 'buttons' ? 'commands' : kind, has,
      toggle: (id) => {
        const p = this.from.get();
        if (!p) return;
        const ids = this.ids(p, kind);
        if (has(id)) { this.setIds(kind, ids.filter((x) => x !== id)); return; }
        if (ids.length >= most) return;
        if (kind === 'buttons') this.from.set({ buttons: [...p.buttons, buttonFor(id)] });
        else this.setIds(kind, [...ids, id]);
      },
    });
  }

  edit(on: boolean): void {
    if (on === this.editing) return;
    this.editing = on;
    const inside = this.node.contains(document.activeElement);
    this.paint();
    if (on) {
      q(this.node, '.mp-scroll').scrollTop = 0;
      this.grow();
      this.name.focus({ preventScroll: true });
      this.name.select();
    } else if (inside) this.toggle.focus({ preventScroll: true });
  }

  private grow(): void {
    this.text.style.height = 'auto';
    if (this.text.scrollHeight) this.text.style.height = `${this.text.scrollHeight + 2}px`;
  }

  paint(): void {
    const p = this.from.get();
    if (!p) return;
    const none = !p.buttons.length && !p.parts.length && !p.colours.length && !p.note.trim();
    setAttr(this.node, 'data-edit', this.editing ? 'yes' : 'no');
    setAttr(this.node, 'data-none', none ? 'yes' : 'no');
    setAttr(this.lists.buttons, 'data-look', p.look);
    setHtml(this.glyph, icon(p.icon), p.icon);
    if (document.activeElement !== this.name && this.name.value !== p.name) this.name.value = p.name;
    if (document.activeElement !== this.text && this.text.value !== p.note) this.text.value = p.note;
    if (this.look.value() !== p.look) this.look.set(p.look);
    setText(this.note, p.note);
    setHtml(this.toggle, this.editing ? T.done : `${icon('rename')}<span>${T.editShort}</span>`, this.editing ? 'done' : 'edit');
    setClass(this.toggle, 'ui-btn-primary', this.editing);
    for (const [kind, has] of [['buttons', p.buttons.length], ['parts', p.parts.length], ['colours', p.colours.length], ['note', p.note.trim().length]] as const) setHidden(q(this.node, `.mp-sec[data-kind="${kind}"]`), !this.editing && !has);
    this.paintButtons(p);
    this.paintParts(p);
    this.paintColours(p);
  }

  private settle(kind: Kind): void {
    const tiles = this.tiles(kind);
    settleRoving(tiles, tiles.find((n) => n === document.activeElement) ?? tiles.find((n) => n.tabIndex === 0));
  }

  private paintButtons(p: MyPanel): void {
    const list = p.buttons.filter((b) => this.editing || b.run.startsWith('engine:') || entryOf(b.run));
    patchList(this.lists.buttons, list, {
      key: (b) => b.run,
      create: (b) => {
        const n = el('<button class="mp-tile mp-btn" type="button"><span class="mp-btn-icon"></span><span class="mp-btn-name"></span></button>');
        n.dataset.id = b.run;
        return n;
      },
      update: (n, b) => {
        const e = entryOf(b.run);
        const glyph = b.icon ?? e?.icon ?? 'command';
        const name = b.name ?? e?.title ?? b.run.slice(b.run.indexOf(':') + 1);
        const off = !e?.enabled;
        n.dataset.icon = glyph;
        setHtml(q(n, '.mp-btn-icon'), icon(glyph), glyph);
        setText(q(n, '.mp-btn-name'), name);
        setAttr(n, 'aria-label', name);
        setTitle(n, [name === e?.title ? '' : name, e?.title ?? '', e?.keys ?? ''].filter(Boolean).join(' · '));
        setClass(n, 'is-on', e?.on === true);
        setClass(n, 'is-off', off);
        if (e?.on === undefined) n.removeAttribute('aria-pressed');
        else setAttr(n, 'aria-pressed', String(e.on));
        setAttr(n, 'aria-disabled', String(off && !this.editing));
      },
    });
    this.settle('buttons');
  }

  private paintParts(p: MyPanel): void {
    const held = heldPart();
    patchList(this.lists.parts, p.parts, {
      key: (x) => x,
      create: (part) => {
        const n = el('<button class="mp-tile mp-part" type="button" draggable="true"><span class="mp-part-pic"><img alt="" draggable="false"></span><span class="mp-part-name"></span></button>');
        n.dataset.id = part;
        setText(q(n, '.mp-part-name'), part);
        this.thumbs.watch(n);
        this.thumbs.assign(n, part, PART_PX);
        if (partInfo(part) === undefined) void askPart(part).then(this.later);
        return n;
      },
      update: (n, part) => {
        const words = [part, partInfo(part)?.description ?? ''].filter(Boolean).join(' · ');
        setTitle(n, words);
        setAttr(n, 'aria-label', words);
        setClass(n, 'is-on', part === held);
        setAttr(n, 'draggable', String(!this.editing));
      },
    });
    this.settle('parts');
  }

  private paintColours(p: MyPanel): void {
    if (p.colours.length && !colourOf(p.colours[0] as number)) void colourTable().catch(() => undefined);
    patchList(this.lists.colours, p.colours, {
      key: String,
      create: (code) => {
        const n = createSwatch();
        n.classList.add('mp-tile');
        n.dataset.id = String(code);
        setAttr(n, 'aria-label', String(code));
        return n;
      },
      update: (n, code) => { const c = colourOf(code); if (c) fillSwatch(n, c, code === currentColour()); },
    });
    this.settle('colours');
  }
}
