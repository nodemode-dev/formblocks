import { el, q, setClass, setDisabled, setHidden, setText } from '../dom';
import { icon } from '../icons';
import { XT } from '../extra-strings';
import { colourField, iconAction, segmented, selectField, sliderField, toggleField, type Control } from '../panel-parts';
import { S, fill } from '../strings';
import { MN } from '../manual-strings';
import { book, type Scope } from './book';
import { ANGLES } from './controls';
import { armedHint } from './hands';
import { removeThing } from './mover';
import type { Stage } from './stage';
import type { Detail, Note, StepLayout, Thing } from './types';

const X = XT.manual;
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

function labelled(text: string, c: Control<unknown> | { node: HTMLElement }, number = false): HTMLElement {
  const n = el('<span class="ui-mn-tool"><span class="ui-mn-tool-label"></span></span>');
  setClass(n, 'is-number', number);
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

  const stepOf = (): StepLayout | null => (book.chosen ? book.stepLayout(book.chosen.step, book.chosen.submodel) : null);
  const own = (t: Thing): boolean => t.el === 'picture' && t.step !== null && book.scope === 'step';
  const angled = (field: 'turn' | 'tilt', most: number): Control<number> => sliderField({
    label: MN[field], min: -most, max: most, value: 0, unit: '°', first: 0,
    onChange: (v) => {
      const [turn, tilt] = angleNow(stepOf());
      void book.change('manual.step_view', { step: thing().step, angle: { turn, tilt, [field]: v } }, thing().submodel);
    },
  });
  const turnBy = angled('turn', 180);
  const tiltBy = angled('tilt', 90);
  const wide = (text: string, hint: string, ic: string, run: () => void): HTMLButtonElement => {
    const b = el<HTMLButtonElement>(`<button class="ui-btn" type="button" title="${hint}">${icon(ic)}<span>${text}</span></button>`);
    b.addEventListener('click', run);
    return b;
  };
  const showAll = iconAction({ label: X.showAll, icon: 'eye', run: () => { void book.change('manual.part_hide', { step: thing().step, off: true }, thing().submodel); } });
  const ownArrows = wide(X.ownArrows, X.ownArrowsHint, 'noteArrow', () => { void book.change('manual.arrows_own', { step: thing().step }, thing().submodel); });
  const autoArrows = wide(X.autoArrows, X.autoArrowsHint, 'noteArrow', () => { void book.change('manual.arrows_own', { step: thing().step, on: false }, thing().submodel); });

  const tools: Array<[HTMLElement, (t: Thing) => boolean]> = [
    [scope.node, (t) => STEP_OWN.has(t.el) && t.step !== null],
    [labelled(S.manual.view, view), (t) => t.el === 'picture'],
    [labelled(MN.turn, turnBy, true), own],
    [labelled(MN.tilt, tiltBy, true), own],
    [labelled(MN.zoom, zoom, true), own],
    [ownArrows, (t) => own(t) && stepOf()?.auto_arrows !== false],
    [autoArrows, (t) => own(t) && stepOf()?.auto_arrows === false],
    [showAll, (t) => own(t) && !!stepOf()?.hidden.length],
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
    [remove, (t) => t.el === 'detail' || t.el === 'note' || t.el === 'arrow'],
  ];
  const partTools = partBar();
  now.append(...tools.map(([n]) => n), partTools.node);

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
  const ways = { parts: [X.parts, X.partsHint, 'move'], arrow: [X.addArrow, X.addArrowHint, 'next'], detail: [MN.addDetail, MN.addDetailHint, 'callout'], note: [MN.addNote, MN.addNoteHint, 'noteArrow'] } as const;
  const adders = (['parts', 'arrow', 'detail', 'note'] as const).map((kind) => {
    const [text, tip, ic] = ways[kind];
    const b = el<HTMLButtonElement>(`<button class="ui-btn" type="button" aria-pressed="false" data-arm="${kind}" title="${tip}">${icon(ic)}<span>${text}</span></button>`);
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
    const parts = partTools.paint();
    setClass(node, 'has-choice', !!t || parts > 0);
    setHidden(hint, !!t || parts > 0);
    setText(hint, book.empty ? '' : book.arm === 'detail' ? MN.pickDetail : book.arm === 'note' ? MN.pickNote : armedHint() || MN.hint);
    setClass(hint, 'is-armed', book.arm !== null);
    setHidden(name, !t && !parts);
    if (t) setText(name, MN.items[t.el] ?? '');
    else if (parts) setText(name, parts === 1 ? X.one : fill(X.many, { n: parts }));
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
      const [turn, tilt] = angleNow(stepOf());
      turnBy.set(turn);
      tiltBy.set(tilt);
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
  for (const what of ['choice', 'arm', 'look', 'layout', 'sheet', 'current', 'pages', 'picked'] as const) book.on(what, paint);
  paint();
  return node;
}

/** The turn and tilt a step's picture is drawn from now: its own, else what its view or the manual's says. */
function angleNow(s: StepLayout | null): [number, number] {
  const every = s?.view ? null : book.value<{ turn: number; tilt: number } | null>('angle');
  const [turn, tilt] = every ? [every.turn, every.tilt] : ANGLES[s?.view ?? book.value<string>('view') ?? 'corner'] ?? [-45, 31];
  return [Math.round(s?.angle?.turn ?? turn), Math.round(s?.angle?.tilt ?? tilt)];
}

/** What can be done with the parts picked on a page. */
function partBar(): { node: HTMLElement; paint: () => number } {
  const node = el('<span class="ui-mn-tool ui-mn-partbar"></span>');
  const layout = (): StepLayout | null => (book.picked ? book.stepLayout(book.picked.step, book.picked.submodel) : null);
  const ids = (): string[] => book.picked?.parts.map((p) => p.id) ?? [];
  const mark = (): { colour: string | null } | undefined => layout()?.marked.find((m) => ids().every((id) => m.parts.includes(id)));
  const moved = (): { arrow: boolean } | undefined => layout()?.moved.find((m) => m.where === book.picked?.where && ids().some((id) => m.parts.includes(id)));
  const outline = toggleField({ label: X.outline, value: false, onChange: (on) => { void book.withPicked('manual.part_mark', on ? { colour: colour.value() } : { off: true }); } });
  const colour = colourField({ label: X.outlineColour, value: '#1f6feb', onChange: (v) => { void book.withPicked('manual.part_mark', { colour: v }); } });
  const arrow = toggleField({ label: X.withArrow, value: true, onChange: (on) => { void book.withPicked('manual.part_move', { arrow: on, where: book.picked?.where }); } });
  const button = (text: string, ic: string, run: () => void): HTMLButtonElement => {
    const b = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${icon(ic)}<span>${text}</span></button>`);
    b.addEventListener('click', run);
    return b;
  };
  const arrowed = labelled(X.withArrow, arrow);
  const back = button(X.back, 'restart', () => { void book.withPicked('manual.part_move', { off: true, where: book.picked?.where }); });
  const hide = button(X.hide, 'eyeOff', () => { void book.withPicked('manual.part_hide'); });
  const only = button(X.only, 'isolate', () => { void book.withPicked('manual.part_hide', { only: true }); });
  node.append(labelled(X.outline, outline), colour.node, arrowed, back, hide, only);
  return {
    node,
    paint: () => {
      const n = ids().length;
      setHidden(node, !n);
      if (!n) return 0;
      const m = mark();
      outline.set(!!m);
      colour.set(m?.colour ?? '#1f6feb');
      setHidden(colour.node, !m);
      const at = moved();
      setHidden(arrowed, !at);
      setHidden(back, !at);
      arrow.set(at?.arrow ?? true);
      return n;
    },
  };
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
  const count = selectField({
    label: X.onPage, value: '1', options: [1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) })),
    onChange: (v) => {
      const first = book.outline[book.current - 1]?.steps[0];
      if (first) void book.change('manual.page_steps', { step: first.step, count: Number(v) }, first.submodel);
    },
  });
  const counted = labelled(X.onPage, count);
  side.append(where, counted);
  end.append(iconAction({ label: MN.smaller, icon: 'minimize', run: () => stage.step(-1) }), percent, iconAction({ label: MN.larger, icon: 'add', run: () => stage.step(1) }), iconAction({ label: MN.fit, icon: 'fit', on: () => stage.fitted, run: () => stage.setZoom(0) }));
  const paint = (): void => {
    const info = book.outline[book.current - 1];
    const of = book.outline.length;
    setText(which, of ? fill(MN.page, { n: book.current, of }) : '');
    setText(where, info ? pageName(info) : '');
    counted.style.visibility = info?.kind === 'steps' ? '' : 'hidden';
    if (info?.steps.length) count.set(String(info.steps.length));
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
