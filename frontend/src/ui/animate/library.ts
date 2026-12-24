import type { AnimationPreset, CustomType } from '../../view/anim-types';
import { AN } from '../anim-strings';
import { el, escapeHtml, patchList, q, setAttr, setHidden, setHtml, setText, setTitle } from '../dom';
import { HS } from '../hide-strings';
import { icon } from '../icons';
import { segmented } from '../panel-parts';
import { openRowMenu, rule, type RowAction } from '../row-menu';
import { runCommand, runFor } from '../run';
import { fill } from '../strings';
import { dragCard } from './drag';
import { miniWall, type Mini } from './mini';
import { time, typeIcon } from './names';
import { exportPreset, importPreset } from './preset-files';
import { onStudio, recipeOf, STILL, studio } from './studio';

export interface LibraryActions {
  add(type: string, at?: number): void;
  preview(type: string): void;
  change(type: string): void;
  fresh(): void;
  use(preset: string): void;
}
interface Card { key: string; type: string; name: string; note: string; mine: boolean; guest: boolean; preset: AnimationPreset | null; head?: string }

const L = AN.library;
let search: HTMLInputElement | null = null;
export function focusSearch(): void { search?.focus({ preventScroll: true }); }

export function mountLibrary(host: HTMLElement, acts: LibraryActions): void {
  const box = el(`<div class="an-lib">
<div class="an-lib-top"><label class="an-search"><span class="an-search-icon">${icon('search')}</span><input class="ui-input" type="search" spellcheck="false" autocomplete="off" placeholder="${L.search}" aria-label="${L.search}"></label>
<button class="ui-btn an-lib-new" type="button"><span class="an-lib-new-icon"></span><span class="an-lib-new-name"></span></button></div>
<div class="ui-pp-scroll an-cards" role="list"></div><p class="an-lib-none" hidden>${L.none}</p></div>`);
  const field = q<HTMLInputElement>(box, 'input');
  const list = q(box, '.an-cards');
  const none = q(box, '.an-lib-none');
  const fresh = q<HTMLButtonElement>(box, '.an-lib-new');
  search = field;
  let tab: 'types' | 'presets' = 'types';
  const minis = new WeakMap<HTMLElement, Mini>();
  const cards = new Map<string, Card>();
  const tops: Record<string, number> = { types: 0, presets: 0 };

  const tabs = segmented({ label: L.title, options: [{ value: 'types', label: L.tabs.types, icon: 'clip' }, { value: 'presets', label: L.tabs.presets, icon: 'preset' }], value: tab, onChange: (v) => { tops[tab] = list.scrollTop; tab = v; paint(); list.scrollTop = tops[tab] ?? 0; } });
  q(box, '.an-lib-top').prepend(tabs.node);

  const build = (): Card[] => {
    if (tab === 'presets') {
      const of = (p: AnimationPreset): Card => ({ key: `p:${p.id}`, type: '', name: p.name, note: p.description, mine: !p.builtIn, guest: false, preset: p });
      return grouped([[L.minePresets, studio.presets.filter((p) => !p.builtIn).map(of), L.noPresets], [L.readyPresets, studio.presets.filter((p) => p.builtIn).map(of), '']]);
    }
    if (!studio.kinds.length) return [];
    const own = (t: CustomType, guest = false): Card => ({ key: `t:custom:${t.id}`, type: `custom:${t.id}`, name: t.name, note: t.description, mine: !t.builtIn && !guest, guest, preset: null });
    const ready = [...studio.kinds.map((k): Card => ({ key: `t:${k.id}`, type: k.id, name: k.name, note: k.description, mine: false, guest: false, preset: null })), ...studio.types.filter((t) => t.builtIn).map((t) => own(t))];
    ready.push({ key: 't:still', type: STILL, name: L.still, note: L.stillNote, mine: false, guest: false, preset: null });
    return grouped([[L.mine, studio.types.filter((t) => !t.builtIn).map((t) => own(t)), L.noMine], [L.came, studio.guests.map((t) => own(t, true)), ''], [L.kinds, ready, '']]);
  };
  const grouped = (all: Array<[string, Card[], string]>): Card[] => {
    const word = field.value.trim().toLowerCase();
    return all.flatMap(([head, of, empty]) => {
      const found = word ? of.filter((c) => `${c.name} ${c.note}`.toLowerCase().includes(word)) : of;
      if (!found.length && (word || !empty)) return [];
      return [{ key: `h:${head}`, type: '', name: head, note: found.length ? '' : empty, mine: false, guest: false, preset: null, head }, ...found];
    });
  };

  const menu = (c: Card, from: HTMLElement): void => {
    const p = c.preset;
    const acts1: RowAction[] = p ? [
      { id: 'use', label: L.use, icon: 'add', run: () => acts.use(p.id) },
      { id: 'export', label: L.exportPreset, icon: 'share', run: () => { void exportPreset(p); } },
      ...(p.builtIn ? [] : [rule('del'), { id: 'delete', label: HS.contextMenu.del, icon: 'delete', run: () => { void runCommand('anim.preset_delete', { preset: p.id }); } }]),
    ] : [
      { id: 'add', label: L.add, icon: 'add', run: () => acts.add(c.type) },
      ...(c.type === STILL ? [] : [
        { id: 'preview', label: L.preview, icon: 'eye', run: () => acts.preview(c.type) },
        rule('own'),
        ...(c.mine ? [{ id: 'edit', label: L.edit, icon: 'rename', run: () => acts.change(c.type) }] : []),
        { id: 'copy', label: L.change, icon: 'duplicate', run: () => acts.change(`copy:${c.type}`) },
      ]),
      ...(c.guest ? [{ id: 'keep', label: L.keep, icon: 'save', run: () => { const t = studio.guests.find((g) => `custom:${g.id}` === c.type); if (t) void runFor('anim.type_save', { type: t }); } }] : []),
      ...(c.mine ? [rule('del'), { id: 'delete', label: HS.contextMenu.del, icon: 'delete', run: () => { void runCommand('anim.type_delete', { type: c.type }); } }] : []),
    ];
    const r = from.getBoundingClientRect();
    openRowMenu(acts1, { x: r.right, y: r.bottom, end: true }, from, fill(L.actions, { name: c.name }));
  };
  const run = (c: Card): void => { if (c.preset) acts.use(c.preset.id); else acts.add(c.type); };

  const create = (c: Card): HTMLElement => {
    if (c.head !== undefined) return el('<div class="an-card-head" role="presentation"><h3></h3><p class="ui-note"></p></div>');
    const n = el(`<div class="an-card" role="listitem"><button class="an-card-main" type="button"><span class="an-card-pic"></span><span class="an-card-text"><span class="an-card-name" data-no-i18n></span><span class="an-card-note"></span></span></button><button class="ui-icon-btn an-card-more" type="button">${icon('more')}</button></div>`);
    const main = q<HTMLButtonElement>(n, '.an-card-main');
    const more = q<HTMLButtonElement>(n, '.an-card-more');
    const card = (): Card | undefined => cards.get(n.dataset.key ?? '');
    if (!c.preset) {
      const mini = miniWall();
      minis.set(n, mini);
      q(n, '.an-card-pic').append(mini.node);
      n.addEventListener('pointerenter', () => mini.play(true));
      n.addEventListener('pointerleave', () => mini.play(false));
      n.addEventListener('focusin', () => mini.play(true));
      n.addEventListener('focusout', () => mini.play(false));
    }
    main.addEventListener('click', () => { const x = card(); if (x) run(x); });
    more.addEventListener('click', () => { const x = card(); if (x) menu(x, more); });
    n.addEventListener('contextmenu', (e) => { e.preventDefault(); const x = card(); if (x) menu(x, more); });
    if (!c.preset) dragCard(main, { ghost: () => { const x = card(); return el(`<div class="an-ghost">${icon(typeIcon(x?.type ?? ''))}<span data-no-i18n>${escapeHtml(x?.name ?? '')}</span></div>`); }, drop: (at) => { const x = card(); if (x) acts.add(x.type, at); } });
    return n;
  };
  const update = (n: HTMLElement, c: Card): void => {
    cards.set(c.key, c);
    if (c.head !== undefined) {
      setText(q(n, 'h3'), c.name);
      setText(q(n, 'p'), c.note);
      setHidden(q(n, 'p'), !c.note);
      return;
    }
    setText(q(n, '.an-card-name'), c.name);
    setText(q(n, '.an-card-note'), c.note);
    setTitle(q(n, '.an-card-main'), `${c.name}\n${c.note}`);
    const more = q(n, '.an-card-more');
    setTitle(more, fill(L.actions, { name: c.name }));
    setAttr(more, 'aria-label', fill(L.actions, { name: c.name }));
    if (c.preset) {
      const kinds = c.preset.animation.clips.map((x) => typeIcon(x.type)).slice(0, 4);
      const long = c.preset.animation.clips.reduce((sum, x) => sum + (x.length ?? 4) + x.hold, 0);
      setHtml(q(n, '.an-card-pic'), `<span class="an-chain">${kinds.map((k) => icon(k)).join('')}</span><span class="an-chain-time">${time(long).replace('.0', '')}</span>`, `${kinds.join()}${long}`);
      return;
    }
    minis.get(n)?.set(c.type === STILL ? null : recipeOf(c.type), { reverse: studio.kinds.find((k) => k.id === c.type)?.reverse, swing: c.type === 'orbit', near: c.type === 'macro' });
  };
  function paint(): void {
    const all = build();
    patchList(list, all, { key: (c) => c.key, create, update });
    setHidden(none, all.length > 0 || !studio.kinds.length);
    setText(q(fresh, '.an-lib-new-name'), tab === 'types' ? L.newType : L.importPreset);
    setHtml(q(fresh, '.an-lib-new-icon'), icon(tab === 'types' ? 'add' : 'open'), tab);
  }

  field.addEventListener('input', paint);
  field.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && field.value) { field.value = ''; paint(); e.preventDefault(); e.stopPropagation(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector<HTMLElement>('.an-card-main')?.focus(); }
  });
  list.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const all = Array.from(list.querySelectorAll<HTMLElement>('.an-card-main'));
    const at = all.findIndex((b) => b.parentElement?.contains(document.activeElement));
    const next = all[at + (e.key === 'ArrowDown' ? 1 : -1)];
    e.preventDefault();
    e.stopPropagation();
    (next ?? (e.key === 'ArrowUp' ? field : null))?.focus();
  });
  fresh.addEventListener('click', () => { if (tab === 'types') acts.fresh(); else void importPreset(); });
  onStudio((what) => { if (what === 'library') paint(); });
  paint();
  host.append(box);
}
