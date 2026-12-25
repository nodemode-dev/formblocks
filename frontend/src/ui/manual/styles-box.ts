import { api } from '../../io/api';
import { el, patchList, q, setAttr, setClass, setDisabled, setHidden, setText, setTitle } from '../dom';
import { Dialog } from '../dialogs';
import { notice, noticeError } from '../notice';
import { iconAction, selectField } from '../panel-parts';
import { roving, settleRoving } from '../roving';
import { S, fill } from '../strings';
import { MN } from '../manual-strings';
import { workspace } from '../workspaces';
import { want } from './artist';
import { book } from './book';
import { PageView } from './page';
import type { StyleCard } from './types';

const T = S.manual;
const DRAWN = 380;
const READY_MADE = 14;
const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

interface Sources { found: boolean; brands: Array<{ name: string }>; templates: Array<{ id: string; name: string }> }

/** The styles as real small pages of the model that is open. */
export function styleGallery(isOpen: () => boolean): { node: HTMLElement; look: () => void } {
  const node = el(`<div class="ui-mn-styles" role="radiogroup" aria-label="${MN.sections.style}"></div>`);
  const views = new Map<string, PageView>();
  const drawn = new Map<string, number>();
  const seen = new Set<string>();
  let edition = 0;

  const page = (s: StyleCard): number => {
    const steps = book.outline.reduce((n, p) => n + p.steps.length, 0);
    return 1 + Math.max(1, Math.ceil((steps * 0.6) / Math.max(1, s.steps_per_page)));
  };
  const look = (): void => {
    if (!isOpen() || workspace() !== 'manual' || book.empty || !book.outline.length) return;
    for (const s of book.styles) {
      if (!seen.has(s.id) || drawn.get(s.id) === edition) continue;
      const mine = edition;
      const ask = (n: number): void => want({
        key: `style:${s.id}`, rank: 5, params: { style: s.id, values: {}, title: book.look.title || undefined, page: n, width: DRAWN },
        got: (p) => {
          const view = views.get(s.id);
          const first = p.pages[0];
          if (!view || !first) return;
          drawn.set(s.id, mine);
          const box = view.node.parentElement as HTMLElement;
          view.node.style.transform = `scale(${box.clientWidth / p.size[0]})`;
          view.show(p, first);
        },
        failed: () => { if (n > 2) ask(2); },
      });
      ask(page(s));
    }
  };
  const spy = new IntersectionObserver((rows) => {
    for (const r of rows) {
      const id = (r.target as HTMLElement).dataset.key ?? '';
      if (r.isIntersecting) seen.add(id);
      else seen.delete(id);
    }
    look();
  }, { rootMargin: '120px' });
  const choose = (n: HTMLElement): void => {
    const id = n.dataset.key ?? '';
    if (!id || id === book.look.style) return;
    const seenFrom = Object.fromEntries(['view', 'angle', 'flat'].filter((k) => k in book.look.values).map((k) => [k, book.look.values[k]]));
    book.setLook({ style: id, values: seenFrom });
  };
  const paint = (): void => {
    if (!book.styles.length) {
      while (node.childElementCount < READY_MADE) node.append(el('<span class="ui-mn-style" aria-hidden="true"><span class="ui-mn-style-room"></span><span class="ui-mn-style-name">&nbsp;</span></span>'));
      return;
    }
    if (!views.size) node.replaceChildren();
    patchList(node, book.styles, {
      key: (s) => s.id,
      create: (s) => {
        const n = el('<button class="ui-mn-style" type="button" role="radio"><span class="ui-mn-style-room"><span class="ui-mn-style-page"></span></span><span class="ui-mn-style-name"></span></button>');
        const view = new PageView();
        q(n, '.ui-mn-style-page').append(view.node);
        views.set(s.id, view);
        spy.observe(n);
        return n;
      },
      update: (n, s) => {
        const at = q(n, '.ui-mn-style-page');
        at.style.aspectRatio = `${s.page[0]} / ${s.page[1]}`;
        setClass(at, 'is-tall', (s.page[1] ?? 1) > (s.page[0] ?? 1));
        at.style.background = s.colours.paper ?? '';
        setText(q(n, '.ui-mn-style-name'), s.name);
        setTitle(n, s.description);
        const on = s.id === book.look.style;
        setClass(n, 'is-on', on);
        setAttr(n, 'aria-checked', String(on));
      },
    });
    const all = Array.from(node.children) as HTMLElement[];
    settleRoving(all, all.find((n) => n.dataset.key === book.look.style));
  };
  node.addEventListener('click', (e) => {
    const n = (e.target as HTMLElement).closest<HTMLElement>('.ui-mn-style');
    if (n) choose(n);
  });
  roving(node, () => Array.from(node.children) as HTMLElement[], choose);
  book.on('look', paint);
  book.on('model', () => { for (const v of views.values()) v.node.replaceChildren(); });
  book.on('pages', () => { edition += 1; look(); });
  paint();
  return { node, look };
}

class SaveStyle extends Dialog {
  private readonly name = el<HTMLInputElement>(`<input class="ui-input" type="text" maxlength="60" spellcheck="false" placeholder="${T.styleNamePlaceholder}" aria-label="${T.styleName}">`);
  private readonly go = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.saveStyle}</button>`);

  constructor() {
    super(MN.saveMine.replace(/\.+$/, ''));
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    this.body.append(this.name);
    this.foot.append(cancel, this.go);
    cancel.addEventListener('click', () => this.close());
    this.name.addEventListener('input', () => setDisabled(this.go, !this.name.value.trim()));
    this.name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void this.save(); } });
    this.go.addEventListener('click', () => { void this.save(); });
  }

  ask(): void {
    const s = book.style();
    this.name.value = s?.custom ? s.name : '';
    setDisabled(this.go, !this.name.value);
    this.open(this.name);
  }

  private async save(): Promise<void> {
    const name = this.name.value.trim();
    if (!name) return;
    let id = slug(name) || 'my-style';
    if (book.styles.some((s) => s.id === id && !s.custom)) id = `my-${id}`.slice(0, 40);
    try {
      await api.run('manual.style_save', { id, name, based_on: book.look.style, values: book.look.values });
      this.close();
      await book.loadStyles();
      book.setLook({ style: id, values: {} });
      notice(fill(T.saved, { name }), 'ok');
    } catch (err) {
      noticeError(err);
    }
  }
}

let asker: SaveStyle | null = null;

export function styleTools(): HTMLElement {
  const node = el('<div class="ui-mn-style-tools"></div>');
  const save = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${MN.saveMine}</button>`);
  save.addEventListener('click', () => { (asker ??= new SaveStyle()).ask(); });
  const remove = iconAction({ label: T.deleteStyle, icon: 'delete', run: () => { void drop(); } });
  const drop = async (): Promise<void> => {
    const s = book.style();
    if (!s?.custom) return;
    try {
      await api.run('manual.style_delete', { id: s.id });
      book.setLook({ style: String(s.values.based_on ?? 'instruction'), values: {} });
      await book.loadStyles();
      notice(fill(T.deleted, { name: s.name }), 'ok');
    } catch (err) {
      noticeError(err);
    }
  };
  let asked = false;
  const from = selectField<string>({ label: T.fromFormdesign, options: [{ value: '', label: T.fromPick }], value: '', onChange: (v) => { void take(v); } });
  const row = el('<div class="ui-mn-from"></div>');
  setHidden(row, true);
  row.append(from.node);
  const take = async (picked: string): Promise<void> => {
    from.set('');
    const [kind, ...rest] = picked.split(':');
    const value = rest.join(':');
    if (!value) return;
    const name = from.node.querySelector<HTMLOptionElement>(`option[value="${CSS.escape(picked)}"]`)?.textContent ?? value;
    let id = slug(name) || 'formdesign-style';
    if (book.styles.some((s) => s.id === id && !s.custom)) id = `my-${id}`.slice(0, 40);
    try {
      await api.run('manual.style_from_formdesign', { id, name, [kind === 'brand' ? 'brand' : 'template']: value, based_on: book.look.style });
      await book.loadStyles();
      book.setLook({ style: id, values: {} });
    } catch (err) {
      noticeError(err);
    }
  };
  const sources = async (): Promise<void> => {
    if (asked) return;
    asked = true;
    try {
      const got = (await api.run('manual.formdesign_sources', {})).result as Sources;
      const list = [...got.brands.map((b) => ({ value: `brand:${b.name}`, label: b.name })), ...got.templates.map((t) => ({ value: `template:${t.id}`, label: t.name }))];
      if (!list.length) return;
      from.setOptions([{ value: '', label: `${T.fromFormdesign}...` }, ...list]);
      setHidden(row, false);
    } catch {
      asked = false;
    }
  };
  void sources();
  node.append(save, remove, row);
  const paint = (): void => setHidden(remove, !book.style()?.custom);
  book.on('look', paint);
  paint();
  return node;
}
