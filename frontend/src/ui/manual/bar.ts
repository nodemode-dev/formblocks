import { el, q, setClass, setDisabled, setHidden, setText } from '../dom';
import { icon } from '../icons';
import { iconAction, segmented, selectField, sliderField, toggleField, type Control } from '../panel-parts';
import { S, fill } from '../strings';
import { MN } from '../manual-strings';
import { book, type Scope } from './book';
import { removeThing } from './mover';
import type { Stage } from './stage';
import type { Detail, Note, Thing } from './types';

const VIEWS = ['corner', 'back-corner', 'front', 'back', 'left', 'right', 'top', 'step', 'current'];
const STEP_OWN = new Set(['picture', 'parts', 'number', 'sub']);

function field(label: string, max: number, done: (text: string) => void): HTMLInputElement {
  const n = el<HTMLInputElement>('<input class="ui-input ui-mn-words" type="text" autocomplete="off">');
  n.maxLength = max;
  n.placeholder = label;
  n.setAttribute('aria-label', label);
  let before = '';
  n.addEventListener('focus', () => { before = n.value; });
  n.addEventListener('change', () => { if (n.value !== before) { before = n.value; done(n.value.trim()); } });
  n.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') n.blur();
    else if (e.key === 'Escape') { n.value = before; n.blur(); } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  return n;
}

function labelled(text: string, c: Control<unknown> | { node: HTMLElement }): HTMLElement {
  const n = el('<span class="ui-mn-tool"><span class="ui-mn-tool-label"></span></span>');
  setText(q(n, '.ui-mn-tool-label'), text);
  n.append(c.node);
  return n;
}

/** The row over the page: what is picked and what can be done with it. */
export function contextBar(): HTMLElement {
  const node = el(`<div class="ui-mn-bar" role="toolbar" aria-label="${MN.hint}"><div class="ui-mn-bar-now"><p class="ui-mn-hint"></p><strong class="ui-mn-name"></strong></div><div class="ui-mn-bar-add"></div></div>`);
  const now = q(node, '.ui-mn-bar-now');
  const hint = q(node, '.ui-mn-hint');
  const name = q(node, '.ui-mn-name');
  const thing = (): Thing => book.chosen as Thing;
  const picked = (): Detail | Note | null => {
    const t = book.chosen;
    if (!t || t.auto) return null;
    const s = book.stepLayout(t.step, t.submodel);
    return (t.el === 'detail' ? s?.details[t.n - 1] : t.el === 'note' ? s?.notes[t.n - 1] : null) ?? null;
  };

  const scope = segmented<Scope>({
    label: MN.scope, value: 'every', options: [{ value: 'every', label: MN.everyStep }, { value: 'step', label: MN.thisStep }],
    onChange: (v) => { void toScope(v); },
  });
  const view = selectField({ label: S.manual.view, value: '', options: [{ value: '', label: MN.asManual }, ...VIEWS.map((v) => ({ value: v, label: MN.views[v] ?? v }))], onChange: (v) => {
    if (book.scope === 'every') book.merge({ view: v || 'corner', angle: null, flat: false });
    else if (v) void book.change('manual.step_view', { step: thing().step, view: v }, thing().submodel);
    else void book.change('manual.step_view', { step: thing().step, clear: true }, thing().submodel);
  } });
  const zoom = sliderField({ label: MN.zoom, min: 40, max: 400, step: 5, value: 100, unit: '%', first: 100, onChange: (v) => { void book.change('manual.step_view', { step: thing().step, zoom: v / 100 }, thing().submodel); } });
  const shape = segmented({ label: MN.shape, value: 'round', options: ['round', 'square'].map((v) => ({ value: v, label: MN.shapes[v] ?? v })), onChange: (v) => { void book.callout(thing(), { shape: v }); } });
  const close = sliderField({ label: MN.zoom, min: 1.5, max: 6, step: 0.1, value: 2.5, unit: 'x', first: 2.5, onChange: (v) => { void book.callout(thing(), { zoom: v }); } });
  const label = field(MN.label, 40, (t) => { void book.callout(thing(), { label: t }); });
  const words = field(MN.noteText, 120, (t) => { if (t) void book.callout(thing(), { text: t }); });
  const line = toggleField({ label: MN.line, value: true, onChange: (on) => { void book.callout(thing(), { line: on }); } });
  const arrow = toggleField({ label: MN.arrow, value: true, onChange: (on) => { void book.callout(thing(), { arrow: on }); } });
  const title = field(S.manual.titlePlaceholder, 120, (t) => book.setLook({ title: t }));
  const looks = segmented({ label: MN.look, value: 'number', options: ['number', 'progress', 'none'].map((v) => ({ value: v, label: MN.pageLooks[v] ?? v })), onChange: (v) => book.set('layout.page_number.look', v) });
  const reset = el<HTMLButtonElement>(`<button class="ui-btn" type="button" title="${MN.resetHint}">${icon('restart')}<span>${MN.reset}</span></button>`);
  const hide = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${icon('eyeOff')}<span>${MN.hideBox}</span></button>`);
  const remove = iconAction({ label: MN.remove, icon: 'delete', run: () => removeThing(thing()) });

  const tools: Array<[HTMLElement, (t: Thing) => boolean]> = [
    [scope.node, (t) => STEP_OWN.has(t.el) && t.step !== null],
    [labelled(S.manual.view, view), (t) => t.el === 'picture'],
    [labelled(MN.zoom, zoom), (t) => t.el === 'picture' && t.step !== null && book.scope === 'step'],
    [shape.node, (t) => t.el === 'detail'],
    [labelled(MN.zoom, close), (t) => t.el === 'detail'],
    [label, (t) => t.el === 'detail'],
    [labelled(MN.line, line), (t) => t.el === 'detail'],
    [words, (t) => t.el === 'note'],
    [labelled(MN.arrow, arrow), (t) => t.el === 'note'],
    [title, (t) => t.el === 'heading' || t.el === 'title'],
    [looks.node, (t) => t.el === 'page_number'],
    [hide, (t) => t.el === 'parts' && t.step !== null],
    [reset, (t) => STEP_OWN.has(t.el) || t.el === 'title' || t.el === 'page_number'],
    [remove, (t) => t.el === 'detail' || t.el === 'note'],
  ];
  now.append(...tools.map(([n]) => n));

  const toScope = async (v: Scope): Promise<void> => {
    const t = thing();
    const own = book.ownOf(t);
    book.setScope(v);
    if (v === 'step' || !own) return;
    const { view: seen, angle, zoom: _size, ...kept } = own;
    await clearOwn(t);
    const over: Record<string, unknown> = Object.keys(kept).length ? { layout: { [t.el]: kept } } : {};
    if (seen || angle) Object.assign(over, { view: seen ?? book.value('view'), angle: full(angle) });
    if (Object.keys(over).length) book.merge(over);
  };
  const full = (a: unknown): unknown => {
    const x = a as { turn?: number; tilt?: number } | undefined;
    return x && x.turn !== undefined && x.tilt !== undefined ? x : null;
  };
  const clearOwn = async (t: Thing): Promise<void> => {
    const s = book.stepLayout(t.step, t.submodel);
    if (s?.layout[t.el]) await book.change('manual.step_layout', { step: t.step, clear: t.el }, t.submodel);
    if (t.el === 'picture' && s && (s.view || s.angle || s.zoom)) await book.change('manual.step_view', { step: t.step, clear: true }, t.submodel);
  };
  reset.addEventListener('click', () => {
    const t = thing();
    if (book.scope === 'step' && t.step !== null) { void clearOwn(t); return; }
    book.reset([`layout.${t.el}`, ...(t.el === 'picture' ? ['view', 'angle', 'flat'] : [])]);
  });
  hide.addEventListener('click', () => removeThing(thing()));

  const add = q(node, '.ui-mn-bar-add');
  const adders = (['detail', 'note'] as const).map((kind) => {
    const b = el<HTMLButtonElement>(`<button class="ui-btn" type="button" aria-pressed="false" title="${kind === 'detail' ? MN.addDetailHint : MN.addNoteHint}">${icon(kind === 'detail' ? 'callout' : 'noteArrow')}<span>${kind === 'detail' ? MN.addDetail : MN.addNote}</span></button>`);
    b.addEventListener('click', () => {
      book.choose(null);
      book.setArm(book.arm === kind ? null : kind);
    });
    return [kind, b] as const;
  });
  add.append(...adders.map(([, b]) => b));

  let last = '';
  const paint = (): void => {
    const t = book.chosen;
    if (t && t.key !== last) {
      const own = book.ownOf(t);
      if (own && book.scope !== 'step') book.scope = 'step';
      else if (!own && book.scope === 'step' && last) book.scope = 'every';
    }
    last = t?.key ?? '';
    setClass(node, 'has-choice', !!t);
    setHidden(hint, !!t);
    setText(hint, book.empty ? '' : book.arm === 'detail' ? MN.pickDetail : book.arm === 'note' ? MN.pickNote : MN.hint);
    setClass(hint, 'is-armed', book.arm !== null);
    setHidden(name, !t);
    if (t) setText(name, MN.items[t.el] ?? '');
    for (const [n, show] of tools) setHidden(n, !t || !show(t));
    for (const [kind, b] of adders) {
      setClass(b, 'is-on', book.arm === kind);
      b.setAttribute('aria-pressed', String(book.arm === kind));
      setDisabled(b, book.empty || book.outline[book.current - 1]?.kind !== 'steps');
    }
    if (!t) return;
    scope.set(book.scope);
    const own = book.ownOf(t);
    if (t.el === 'picture') {
      const named = book.scope === 'step' ? (own?.view as string | undefined) ?? '' : book.value<string>('view') ?? 'corner';
      view.set(named);
      zoom.set(Math.round(Number(own?.zoom ?? 1) * 100));
    } else if (t.el === 'detail') {
      const d = picked() as Detail | null;
      shape.set(d?.shape ?? book.value<string>('layout.details.shape') ?? 'round');
      close.set(d?.zoom ?? t.zoomed ?? 2.5);
      line.set(d?.line ?? true);
      if (document.activeElement !== label) label.value = d?.label ?? '';
    } else if (t.el === 'note') {
      const d = picked() as Note | null;
      arrow.set(d?.arrow ?? true);
      if (document.activeElement !== words) words.value = d?.text ?? '';
    } else if (t.el === 'heading' || t.el === 'title') {
      if (document.activeElement !== title) title.value = book.look.title;
    } else if (t.el === 'page_number') looks.set(book.value<string>('layout.page_number.look') ?? 'number');
  };
  for (const what of ['choice', 'arm', 'look', 'layout', 'sheet', 'current', 'pages'] as const) book.on(what, paint);
  paint();
  return node;
}

/** The row under the page: turning pages and zooming. */
export function pageBar(stage: Stage): HTMLElement {
  const node = el('<div class="ui-mn-nav"><div class="ui-mn-nav-side"></div><div class="ui-mn-nav-mid"></div><div class="ui-mn-nav-side is-end"></div></div>');
  const [side, mid, end] = Array.from(node.children) as [HTMLElement, HTMLElement, HTMLElement];
  const where = el('<span class="ui-mn-where"></span>');
  const which = el('<span class="ui-mn-which" role="status"></span>');
  const prev = iconAction({ label: MN.before, icon: 'prev', run: () => book.go(book.current - 1) });
  const next = iconAction({ label: MN.after, icon: 'next', run: () => book.go(book.current + 1) });
  const percent = el<HTMLButtonElement>(`<button class="ui-btn ui-mn-percent" type="button" title="${MN.fit}"></button>`);
  percent.addEventListener('click', () => stage.setZoom(stage.fitted ? 100 : 0));
  mid.append(prev, which, next);
  side.append(where);
  end.append(iconAction({ label: MN.smaller, icon: 'minimize', run: () => stage.step(-1) }), percent, iconAction({ label: MN.larger, icon: 'add', run: () => stage.step(1) }), iconAction({ label: MN.fit, icon: 'fit', on: () => stage.fitted, run: () => stage.setZoom(0) }));
  const paint = (): void => {
    const info = book.outline[book.current - 1];
    const of = book.outline.length;
    setText(which, of ? fill(MN.page, { n: book.current, of }) : '');
    setText(where, info ? pageName(info) : '');
    setDisabled(prev, !of || book.current <= 1);
    setDisabled(next, book.current >= of);
  };
  for (const what of ['pages', 'current', 'sheet'] as const) book.on(what, paint);
  stage.onZoom(() => {
    setText(percent, `${stage.percent()}%`);
    const fit = end.lastElementChild as HTMLElement;
    setClass(fit, 'is-on', stage.fitted);
  });
  paint();
  return node;
}

export function pageName(info: { kind: string; steps: Array<{ number: number; group: string | null }> }): string {
  const [first] = info.steps;
  const last = info.steps[info.steps.length - 1];
  if (!first || !last) return MN.kinds[info.kind] ?? '';
  const told = first === last ? fill(MN.stepOn, { n: first.number }) : fill(MN.stepsOn, { n: first.number, to: last.number });
  return first.group ? `${first.group} · ${told}` : told;
}
