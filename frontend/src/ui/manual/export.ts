import { api } from '../../io/api';
import { catalogue } from '../../io/catalogue';
import { askFolder, canAsk, savedIn, systemPlaces } from '../../io/dialog';
import { live } from '../../io/live';
import { stayAwake } from '../awake';
import { docStore } from '../doc-store';
import { el, q, setClass, setDisabled, setHidden, setText, store, stored } from '../dom';
import { findFormDesign, formDesign, formDesignLine, onFormDesign, openInFormDesign } from '../formdesign-status';
import { FD } from '../formdesign-strings';
import { translated } from '../i18n';
import { icon } from '../icons';
import { notice } from '../notice';
import { panelRow, panelSection, selectField, toggleField } from '../panel-parts';
import { openPreferences } from '../prefs';
import { S, fill } from '../strings';
import { MN } from '../manual-strings';
import { book } from './book';
import { printManual } from './print';

const T = S.manual;
const KEY = 'formblocks.manual';
type Way = 'pdf' | 'html' | 'formdesign';
interface Made { manuals: Array<{ style: string; folder: string; formdesign?: { error?: string; warnings?: string[]; saved?: string[] } }>; folder: string }
interface Kept { folder: string; animation: string }

function kept(): Kept {
  try {
    const k = JSON.parse(stored(KEY) ?? '{}') as Partial<Kept>;
    return { folder: k.folder ?? '', animation: k.animation ?? '' };
  } catch {
    return { folder: '', animation: '' };
  }
}

const folderName = (): string => `${(book.title || T.title).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80)} manual`;
const inside = (folder: string, name: string): string => `${folder.replace(/[\\/]+$/, '')}${folder.includes('\\') && !folder.includes('/') ? '\\' : '/'}${name}`;

/** One place for everything that leaves the workspace: a PDF, a web page, or the manual opened in FormDesign. */
export function exportBox(): HTMLElement {
  const node = el(`<section class="ui-mn-export" aria-label="${MN.export}"><div class="ui-mn-ways"></div><div class="ui-mn-fd"><p class="ui-note ui-mn-fd-line" role="status"></p><button class="ui-btn" type="button" data-a="find" title="${FD.findHint}">${FD.find}</button><button class="ui-btn" type="button" data-a="where">${MN.where}</button></div><div class="ui-mn-work" hidden><div class="ui-mn-work-bar"><i></i></div><span class="ui-mn-work-say" role="status"></span><button class="ui-btn" type="button">${MN.stop}</button></div></section>`);
  const ways = q(node, '.ui-mn-ways');
  const line = q(node, '.ui-mn-fd-line');
  const find = q<HTMLButtonElement>(node, '[data-a="find"]');
  const where = q<HTMLButtonElement>(node, '[data-a="where"]');
  const work = q(node, '.ui-mn-work');
  const meter = q(work, 'i');
  const say = q(work, '.ui-mn-work-say');
  const halt = q<HTMLButtonElement>(work, 'button');
  const way = (id: Way, label: string, glyph: string, first = false): HTMLButtonElement => {
    const b = el<HTMLButtonElement>(`<button class="ui-btn${first ? ' ui-btn-primary' : ''}" type="button">${icon(glyph)}<span></span></button>`);
    setText(q(b, 'span:last-child'), label);
    b.addEventListener('click', () => { void run(id); });
    ways.append(b);
    return b;
  };
  const pdf = way('pdf', MN.pdf, 'exportPdf', true);
  const html = way('html', MN.html, 'exportHtml');
  const fd = way('formdesign', FD.open, 'formdesign');
  setClass(fd, 'is-wide', true);
  fd.title = FD.openHint;
  setHidden(pdf, systemPlaces());
  setHidden(fd, systemPlaces());
  setClass(html, 'is-wide', systemPlaces());
  setClass(html, 'ui-btn-primary', systemPlaces());

  const more = panelSection({ title: MN.more, keep: 'manual.more', open: false });
  const film = selectField<string>({ label: T.animation, value: '', options: [{ value: '', label: T.animationNone }], onChange: () => keep() });
  let all = false;
  const every = toggleField({ label: T.all, value: false, onChange: (on) => { all = on; } });
  const folder = el<HTMLInputElement>(`<input class="ui-input ui-path-input" type="text" spellcheck="false" autocomplete="off" placeholder="${T.folderPlaceholder}" aria-label="${T.folder}">`);
  folder.value = kept().folder;
  const place = panelRow(T.folder, folder, { stack: true }).node;
  setHidden(place, canAsk());
  const filmRow = panelRow(T.animation, film, { note: T.animationNote }).node;
  setHidden(filmRow, systemPlaces());
  more.body.append(place, filmRow, panelRow(T.all, every, { note: T.allNote }).node);
  node.append(more.node);
  const keep = (): void => store(KEY, JSON.stringify({ folder: folder.value.trim(), animation: film.value() } satisfies Kept));

  let busy = false;
  let last: { doc: string; folder: string } | null = null;
  const paint = (): void => {
    const known = formDesign();
    const lost = !known?.can_make;
    setText(line, formDesignLine());
    line.title = line.textContent ?? '';
    setClass(line, 'is-bad', known?.reason === 'setting' || known?.reason === 'core');
    setHidden(find, !known?.reason || known.reason === 'mobile');
    setHidden(where, !known?.reason || known.reason === 'mobile');
    setText(q(pdf, 'span:last-child'), lost ? MN.print : MN.pdf);
    pdf.title = lost ? MN.printHint : '';
    const off = busy || book.empty;
    setDisabled(pdf, off);
    setDisabled(html, off);
    setDisabled(fd, off || !known?.can_make || !known.can_open);
    setHidden(work, !busy);
  };

  const kinds = async (): Promise<void> => {
    const list: Array<{ value: string; label: string }> = [];
    if (catalogue.all().some((c) => c.name === 'anim.list')) try {
      list.push(...((await api.run('anim.list', {})).result as { animations: Array<{ name: string }> }).animations.map((a) => ({ value: a.name, label: a.name })));
    } catch { void 0; }
    try {
      list.push(...translated(((await api.run('play.kinds', {})).result as { kinds: Array<{ id: string; name: string }> }).kinds).map((k) => ({ value: k.id, label: k.name })));
    } catch { void 0; }
    film.setOptions([{ value: '', label: T.animationNone }, ...list]);
    const was = kept().animation;
    if (list.some((k) => k.value === was)) film.set(was);
  };
  more.node.querySelector('.ui-sec-toggle')?.addEventListener('click', () => { if (more.isOpen()) void kinds(); });
  if (more.isOpen()) void kinds();

  const whereTo = async (): Promise<string | null> => {
    const name = folderName();
    if (systemPlaces()) {
      const asked = await askFolder(T.title, name);
      return asked.kind === 'path' ? asked.path : null;
    }
    if (canAsk()) {
      const asked = await askFolder(T.title);
      return asked.kind === 'path' ? inside(asked.path, name) : null;
    }
    const typed = folder.value.trim();
    if (typed) { keep(); return inside(typed, name); }
    more.setOpen(true);
    folder.focus();
    notice(T.needFolder);
    return null;
  };

  const run = async (id: Way): Promise<void> => {
    if (busy) return;
    if (id === 'pdf' && !formDesign()?.can_make) {
      begin();
      try { await printManual(progress); } catch (err) { fail(err); }
      end();
      return;
    }
    const at = `${docStore.state.tab ?? ''}|${docStore.state.path ?? ''}|${docStore.state.submodel}`;
    const to = id === 'formdesign' && last?.doc === at ? last.folder : await whereTo();
    if (!to) return;
    last = systemPlaces() ? null : { doc: at, folder: to };
    begin();
    try {
      await book.settled();
      const params: Record<string, unknown> = { folder: to, formats: [id === 'formdesign' ? 'fdes' : id] };
      if (all) params.style = 'all';
      if (film.value() && id === 'html' && !systemPlaces()) params.animation = film.value();
      const made = (await api.runLong('manual.make', params)).result as Made;
      const told = [...new Set(made.manuals.flatMap((m) => [m.formdesign?.error, ...(m.formdesign?.warnings ?? [])]).filter((t): t is string => !!t))];
      const seen = systemPlaces() ? await savedIn(to) : made.folder;
      if (told.length) {
        notice(told.join(' '), made.manuals.some((m) => m.formdesign?.error) ? 'error' : 'info');
        void findFormDesign();
      } else if (id !== 'formdesign') notice(made.manuals.length > 1 ? fill(T.made, { count: made.manuals.length, folder: seen }) : fill(T.madeOne, { style: book.style()?.name ?? '', folder: seen }), 'ok');
      const file = made.manuals[0]?.formdesign?.saved?.find((f) => f.endsWith('.fdes'));
      if (id === 'formdesign' && file) await openInFormDesign(file);
    } catch (err) {
      fail(err);
    }
    end();
  };
  let stopping = false;
  let rest: (() => void) | null = null;
  const begin = (): void => { rest = stayAwake(); busy = true; stopping = false; progress(0, 0); paint(); };
  const end = (): void => { rest?.(); busy = false; paint(); book.refresh(); };
  const fail = (err: unknown): void => { if (stopping) notice(MN.stopped); else notice(err instanceof Error ? err.message : String(err), 'error'); };
  const progress = (done: number, of: number): void => {
    meter.style.transform = `scaleX(${of ? done / of : 0})`;
    setText(say, of ? `${done} / ${of}` : fill(T.making, { steps: docStore.state.steps }));
  };
  live.on('manual', (m) => { if (busy && m.making) progress(Number(m.done) || 0, Number(m.of) || 0); });
  halt.addEventListener('click', () => {
    stopping = true;
    void api.run('manual.preview_cancel', { making: true }).catch(() => undefined);
  });
  find.addEventListener('click', () => { void findFormDesign(); });
  where.addEventListener('click', () => openPreferences('building'));
  onFormDesign(paint);
  book.on('pages', paint);
  void findFormDesign();
  paint();
  return node;
}
