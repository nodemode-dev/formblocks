import { EASES, GROUPS, ORDERS, type CustomType, type Recipe } from '../../view/anim-types';
import { AN } from '../anim-strings';
import { el, q, setAttr, setHidden, setText } from '../dom';
import { icon } from '../icons';
import { notice } from '../notice';
import { panelRow, panelSection, selectField, sliderField, toggleField, type Control } from '../panel-parts';
import { runFor } from '../run';
import { S, fill } from '../strings';
import { textField } from './fields';
import { miniWall } from './mini';
import { preview, stop } from './player-link';
import { clipOf, editClip, nameOf, studio } from './studio';

export interface TypeFormOpen { id: string | null; name: string; from: string; recipe: Recipe; reverse: boolean }
export interface TypeForm { node: HTMLElement; isOpen(): boolean; open(o: TypeFormOpen): void; close(): void }

const T = AN.type;
const STUD = 20;
type Side = keyof typeof T.sides;
const SIDES: Side[] = ['up', 'down', 'left', 'right', 'toward', 'away', 'none'];
const ARROW: Record<Side, [number, number, number]> = { up: [0, 1, 0], down: [0, -1, 0], left: [-1, 0, 0], right: [1, 0, 0], toward: [0, 0, 1], away: [0, 0, -1], none: [0, 0, 0] };
const pickOf = <V>(from: readonly V[]): V => from[Math.floor(Math.random() * from.length)] as V;
const between = (a: number, b: number, step: number): number => Number((Math.round((a + Math.random() * (b - a)) / step) * step).toFixed(3));

function sideOf(r: Recipe): Side | 'mixed' {
  const v = [r.from.across, r.from.up, r.from.toward];
  const some = v.filter((n) => Math.abs(n) > 0.5);
  if (!some.length) return 'none';
  if (some.length > 1) return 'mixed';
  return SIDES.find((s) => ARROW[s].every((a, i) => Math.sign(a) === Math.sign(Math.abs(v[i] ?? 0) > 0.5 ? v[i] ?? 0 : 0))) ?? 'mixed';
}
const farOf = (r: Recipe): number => Math.hypot(r.from.across, r.from.up, r.from.toward);

function surprise(): Recipe {
  const side = pickOf(SIDES);
  const far = side === 'none' ? 0 : between(60, 420, 20);
  const [x, y, z] = ARROW[side];
  const plain = side === 'none';
  const some = (chance: number, value: () => number): number => (Math.random() < chance ? value() : 0);
  return {
    order: pickOf(ORDERS), group: pickOf(['part', 'part', 'part', 'step', 'layer', 'colour'] as const), each: between(0.4, 1.8, 0.1), overlap: between(0.4, 0.92, 0.02), pause: some(0.25, () => between(0.05, 0.4, 0.05)),
    from: { across: x * far, up: y * far, toward: z * far, space: 'view' }, outward: some(plain ? 0.8 : 0.25, () => between(60, 300, 20)), scatter: some(0.25, () => between(40, 240, 20)), spiral: some(0.25, () => pickOf([-1, -0.5, 0.5, 1, 1.5])),
    spin: some(0.35, () => pickOf([-360, -180, 90, 180, 360])), tip: some(0.25, () => pickOf([-90, 45, 90])), size: Math.random() < 0.35 || plain ? between(0, 0.4, 0.05) : 1, opacity: Math.random() < 0.6 ? 0 : 1,
    ease: pickOf(EASES), edges: Math.random() < 0.3 ? 'accent' : 'part', dim: some(0.15, () => 0.4), ghost: Math.random() < 0.2,
  };
}

/** The form for a type of one's own: what it changes shows on the model at once, and nothing is kept until Save. */
export function mountTypeForm(o: { closed(): void; opened(): void }): TypeForm {
  const node = el(`<div class="an-page an-type" role="group" aria-label="${T.title}" hidden><header class="an-page-head"><span class="an-type-pic"></span><span class="an-page-text"><b class="an-page-title">${T.title}</b><span class="an-page-note"></span></span><button class="ui-icon-btn" type="button" data-close title="${S.close}" aria-label="${S.close}">${icon('close')}</button></header></div>`);
  const mini = miniWall();
  q(node, '.an-type-pic').append(mini.node);
  let r: Recipe | null = null;
  let own: string | null = null;
  let reverse = false;
  let from = '';
  let side: Side = 'up';
  const keepers: Array<() => void> = [];
  let due = 0;
  const changed = (): void => {
    if (!r) return;
    mini.set(r, { reverse });
    window.clearTimeout(due);
    due = window.setTimeout(() => { if (r) preview(r, reverse); }, 60);
  };
  const row = <V>(label: string, control: Control<V>, get: (x: Recipe) => V): HTMLElement => {
    keepers.push(() => { if (r) control.set(get(r)); });
    return panelRow(label, control).node;
  };
  const slide = (label: string, min: number, max: number, step: number, unit: string, first: number, get: (x: Recipe) => number, set: (x: Recipe, v: number) => void, type: [number, number] = [min, max]): HTMLElement => {
    const put = (v: number): void => { if (r) { set(r, v); changed(); } };
    return row(label, sliderField({ label, min, max, step, value: first, unit, first, typeMin: type[0], typeMax: type[1], onInput: put, onChange: put }), get);
  };
  const choice = <V extends string>(label: string, values: readonly V[], words: Record<V, string>, get: (x: Recipe) => V, set: (x: Recipe, v: V) => void): HTMLElement =>
    row(label, selectField<V>({ label, options: values.map((v) => ({ value: v, label: words[v] })), value: values[0] as V, onChange: (v) => { if (r) { set(r, v); changed(); paint(); } } }), get);
  const toggle = (label: string, get: (x: Recipe) => boolean, set: (x: Recipe, v: boolean) => void): HTMLElement =>
    row(label, toggleField({ label, value: false, onChange: (v) => { if (r) { set(r, v); changed(); } } }), get);

  const name = textField(T.name, () => undefined);
  const top = el('<div class="an-page-body"></div>');
  const luck = el<HTMLButtonElement>(`<button class="ui-btn an-wide" type="button">${icon('playScatter')}<span>${T.surprise}</span></button>`);
  luck.addEventListener('click', () => { r = surprise(); paint(); changed(); });
  top.append(panelRow(T.name, name).node, luck);

  const order = panelSection({ title: T.order, keep: 'animate.type.order' });
  order.body.append(
    choice(T.arrive, ORDERS, T.orders, (x) => x.order, (x, v) => { x.order = v; }),
    choice(T.group, GROUPS, T.groups, (x) => x.group, (x, v) => { x.group = v; }),
    slide(T.each, 0.1, 5, 0.1, 's', 0.8, (x) => x.each, (x, v) => { x.each = v; }, [0.05, 60]),
    slide(T.overlap, 0, 95, 1, '%', 80, (x) => Math.round(x.overlap * 100), (x, v) => { x.overlap = v / 100; }),
    slide(T.pause, 0, 3, 0.05, 's', 0, (x) => x.pause, (x, v) => { x.pause = v; }, [0, 30]),
  );

  const where = panelSection({ title: T.from, keep: 'animate.type.from' });
  const pad = el(`<div class="an-sides" role="group" aria-label="${T.come}">${SIDES.map((s) => `<button class="ui-display-opt" type="button" data-side="${s}">${T.sides[s]}</button>`).join('')}</div>`);
  const aim = (s: Side, far: number): void => {
    if (!r) return;
    const [x, y, z] = ARROW[s];
    r.from = { ...r.from, across: x * far, up: y * far, toward: z * far };
  };
  pad.addEventListener('click', (e) => {
    const s = (e.target as Element).closest<HTMLElement>('[data-side]')?.dataset.side as Side | undefined;
    if (!s || !r) return;
    side = s;
    aim(s, s === 'none' ? 0 : farOf(r) || 200);
    paint();
    changed();
  });
  const far = slide(T.far, 0, 40, 0.5, T.studs, 10, (x) => Math.round((farOf(x) / STUD) * 10) / 10, (x, v) => {
    const now = farOf(x);
    if (now > 0.5) { const by = (v * STUD) / now; x.from = { ...x.from, across: x.from.across * by, up: x.from.up * by, toward: x.from.toward * by }; }
    else aim(side === 'none' ? 'up' : side, v * STUD);
    if (v === 0) paint();
  }, [0, 250]);
  where.body.append(
    panelRow(T.come, pad, { stack: true }).node, far,
    slide(T.outward, -20, 40, 0.5, T.studs, 0, (x) => x.outward / STUD, (x, v) => { x.outward = v * STUD; }, [-250, 250]),
    slide(T.scatter, 0, 40, 0.5, T.studs, 0, (x) => x.scatter / STUD, (x, v) => { x.scatter = v * STUD; }, [0, 250]),
    slide(T.spiral, -3, 3, 0.25, 'x', 0, (x) => x.spiral, (x, v) => { x.spiral = v; }, [-10, 10]),
    toggle(T.view, (x) => x.from.space === 'view', (x, v) => { x.from.space = v ? 'view' : 'model'; }),
  );

  const motion = panelSection({ title: T.motion, keep: 'animate.type.motion' });
  motion.body.append(
    choice(T.ease, EASES, T.eases, (x) => x.ease, (x, v) => { x.ease = v; }),
    slide(T.spin, -720, 720, 15, '°', 0, (x) => x.spin, (x, v) => { x.spin = v; }, [-3600, 3600]),
    slide(T.tip, -180, 180, 5, '°', 0, (x) => x.tip, (x, v) => { x.tip = v; }, [-360, 360]),
    slide(T.size, 0, 200, 5, '%', 100, (x) => Math.round(x.size * 100), (x, v) => { x.size = v / 100; }, [0, 500]),
  );

  const look = panelSection({ title: T.look, keep: 'animate.type.look' });
  look.body.append(
    slide(T.fade, 0, 100, 5, '%', 0, (x) => Math.round((1 - x.opacity) * 100), (x, v) => { x.opacity = Math.round(100 - v) / 100; }),
    slide(T.dim, 0, 100, 5, '%', 0, (x) => Math.round(x.dim * 100), (x, v) => { x.dim = v / 100; }),
    toggle(T.edges, (x) => x.edges === 'accent', (x, v) => { x.edges = v ? 'accent' : 'part'; }),
    toggle(T.ghost, (x) => x.ghost, (x, v) => { x.ghost = v; }),
  );

  const foot = el(`<footer class="an-type-foot"><button class="ui-btn" type="button" data-a="new">${T.saveNew}</button><button class="ui-btn ui-btn-primary" type="button" data-a="save">${AN.video.go}</button></footer>`);
  node.append(top, order.node, where.node, motion.node, look.node, foot);

  const paint = (): void => {
    if (!r) return;
    for (const fn of keepers) fn();
    const on = sideOf(r);
    if (on !== 'mixed') side = on;
    for (const b of Array.from(pad.children) as HTMLElement[]) {
      setAttr(b, 'aria-pressed', String(b.dataset.side === on));
      b.classList.toggle('is-on', b.dataset.side === on);
    }
  };
  const save = async (fresh: boolean): Promise<void> => {
    if (!r) return;
    let title = name.value() || T.first;
    const taken = (t: string): boolean => studio.types.some((x) => x.name.toLowerCase() === t.toLowerCase() && (fresh || x.id !== own));
    for (let n = 2, stem = title; taken(title); n++) title = `${stem} ${n}`;
    const got = await runFor('anim.type_save', { type: { ...(own && !fresh ? { id: own } : {}), name: title, recipe: r } });
    if (!got) return;
    const made = (got.result as { type: CustomType; clip_type: string });
    const p = studio.pick;
    if (p.what === 'clip' && clipOf(p.id)?.type === from) editClip(p.id, (c) => { c.type = made.clip_type; if (reverse) c.reverse = !c.reverse; });
    notice(fill(T.saved, { name: made.type.name }), 'ok');
    form.close();
  };
  foot.addEventListener('click', (e) => { const a = (e.target as Element).closest<HTMLElement>('[data-a]')?.dataset.a; if (a) void save(a === 'new'); });
  q(node, '[data-close]').addEventListener('click', () => form.close());
  node.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); form.close(); } });

  const form: TypeForm = {
    node,
    isOpen: () => r !== null,
    open: (x) => {
      r = JSON.parse(JSON.stringify(x.recipe)) as Recipe;
      own = x.id;
      from = x.from;
      reverse = x.reverse;
      name.set(x.name || (x.from ? fill(AN.timeline.copyName, { name: nameOf(x.from) }) : T.first));
      setText(q(node, '.an-page-note'), x.from && !x.id ? nameOf(x.from) : '');
      setHidden(q(foot, '[data-a="new"]'), !own);
      paint();
      mini.set(r, { reverse });
      mini.play(true);
      preview(r, reverse);
      o.opened();
    },
    close: () => {
      if (!r) return;
      window.clearTimeout(due);
      r = null;
      mini.play(false);
      stop();
      o.closed();
    },
  };
  return form;
}
