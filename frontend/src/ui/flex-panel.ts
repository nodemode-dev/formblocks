import '../styles/flex-panel.css';
import { api, ApiError } from '../io/api';
import type { FlexDrawing, FlexPart } from '../view/flex-edit';
import { flexEditor, whenFlexEditor } from '../view/flex-edit';
import type { PointerRay } from '../view/doc-types';
import { commands } from './commands';
import { currentColour } from './current-colour';
import { docStore } from './doc-store';
import { el, q, setClass, setHidden, setText } from './dom';
import { XT } from './extra-strings';
import { icon } from './icons';
import { notice } from './notice';
import { panelRow, panelSection, segmented, selectField, sliderField, toggleField } from './panel-parts';
import { heldPick } from './placing';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { S, fill } from './strings';
import { onWorkspace, openWorkspace, workspace } from './workspaces';

const F = XT.flex;
const STUD = 20;
const KINDS = ['hose', 'ribbed', 'axle', 'string', 'rope', 'band', 'belt', 'chain', 'repeat', 'outline'] as const;
type Kind = (typeof KINDS)[number];
const LOOPS: readonly string[] = ['band', 'belt', 'chain'];
const LINKED: readonly string[] = ['chain', 'repeat'];

interface Point { at: number[]; pull?: number[]; pull_in?: number[]; twist?: number }
interface Wheel { at: number[]; radius: number; side: number }
interface Shape { kind: Kind; points?: Point[]; wheels?: Wheel[]; closed?: boolean; tension?: number; length?: number; hang?: boolean; slack?: number; sag?: string; count?: number; part?: string; outline?: number[][]; colours?: number[]; [size: string]: unknown }
interface Told { id: string; kind: Kind; title: string; shape: Shape; length: number; studs: number; count?: number; least?: number; over?: number; line: number[][]; handles: FlexDrawing['handles'] }

let open = false;
let now: Told | null = null;
let point = 0;
let token = 0;
let opener: (() => void) | null = null;

export const flexOpen = (): boolean => open;

/** The one flexible part that is selected, when nothing else is. */
function chosenId(): string | null {
  const ids = docStore.state.selection;
  const p = ids.length === 1 ? docStore.placements.get(ids[0] ?? '') : undefined;
  return p?.flex ? p.id : null;
}

const drawingOf = (t: Told): FlexDrawing => ({ line: t.line, handles: t.handles, wheels: LOOPS.includes(t.kind), closed: Boolean(t.shape.closed) });

/** Asks the engine what a change would make, one question at a time and the newest last, so a drag never queues up. */
let asking = false;
let next: { name: string; params: Record<string, unknown> } | null = null;
async function preview(name: string, params: Record<string, unknown>, said: (t: Told | null, why?: string) => void): Promise<void> {
  if (asking) { next = { name, params }; return; }
  asking = true;
  const mine = token;
  try {
    const got = (await api.run(name, params)).result as Told;
    if (mine === token) said(got);
  } catch (err) {
    if (mine === token) said(null, err instanceof ApiError ? err.message : String(err));
  }
  asking = false;
  const waiting = next;
  next = null;
  if (waiting && mine === token) void preview(waiting.name, waiting.params, said);
}

onShellMounted(({ hosts }) => {
  const panel = el(`<section class="ui-build-panel ui-flex-panel" role="dialog" aria-label="${F.title}" hidden>
<header class="ui-build-head"><h3>${F.title}</h3><button type="button" class="ui-icon-btn ui-flex-close" aria-label="${F.close}" title="${F.close}">${icon('close')}</button></header>
<p class="ui-build-status" aria-live="polite"></p></section>`);
  const status = q(panel, '.ui-build-status');
  const say = (text: string, bad = false): void => { setText(status, text); setClass(status, 'is-bad', bad); };

  const make = panelSection({ title: F.make, keep: 'flex.make' });
  const kinds = el('<div class="ui-flex-kinds"></div>');
  for (const k of KINDS) {
    const b = el<HTMLButtonElement>(`<button class="ui-flex-kind" type="button" title="${F.notes[k]}">${icon(`flex_${k}`)}<span>${F.kinds[k]}</span></button>`);
    b.addEventListener('click', () => { void create(k); });
    kinds.append(b);
  }
  const linkInput = el<HTMLInputElement>(`<input class="ui-input" type="text" spellcheck="false" autocomplete="off" placeholder="${F.linkHint}" aria-label="${F.link}">`);
  const cross = toggleField({ label: F.cross, value: false, onChange: () => undefined });
  make.body.append(kinds, panelRow(F.link, linkInput).node, panelRow(F.cross, cross).node, el(`<p class="ui-note">${F.makeNote}</p>`));

  const send = (params: Record<string, unknown>): void => {
    const id = now?.id;
    if (!id) return;
    void runCommand('flex.set', { id, ...params }).then((done) => { if (!done) void read(); });
  };
  const live = (params: Record<string, unknown>): void => {
    if (now) void preview('flex.get', { id: now.id, ...params }, (t, why) => { if (t) { flexEditor()?.set(drawingOf(t), point); tell(t); } else say(why ?? '', true); });
  };
  const slider = (label: string, min: number, max: number, step: number, unit: string, build: (v: number) => Record<string, unknown>, typeMax = max * 100): ReturnType<typeof sliderField> =>
    sliderField({ label, min, max, step, typeMin: min, typeMax, value: min, unit, onInput: (v) => live(build(v)), onChange: (v) => send(build(v)) });

  const shape = panelSection({ title: F.shape, keep: 'flex.shape' });
  const said = el('<p class="ui-flex-told"></p>');
  const tension = slider(F.tension, 0, 100, 1, '%', (v) => ({ tension: v / 100 }), 100);
  const keepLength = toggleField({ label: F.keepLength, value: false, onChange: (on) => send({ length: on ? now?.length ?? 0 : 0 }) });
  const length = slider(F.length, 1, 60, 0.5, F.studs, (v) => ({ length: v * STUD }));
  const hang = toggleField({ label: F.hang, value: false, onChange: (on) => send({ hang: on }) });
  const closed = toggleField({ label: F.closed, value: false, onChange: (on) => send({ closed: on }) });
  const slack = slider(F.slack, 0, 200, 1, 'LDU', (v) => ({ slack: v }));
  const sag = selectField({ label: F.sag, value: 'top', options: Object.entries(F.sags).map(([value, label]) => ({ value, label })), onChange: (v) => send({ sag: v }) });
  const count = slider(F.count, 1, 200, 1, '', (v) => ({ count: v }), 2000);
  const autoCount = toggleField({ label: F.autoCount, value: true, onChange: (on) => send({ count: on ? 0 : now?.count ?? 1 }) });
  const sizes: Record<string, ReturnType<typeof sliderField>> = {
    radius: slider(F.sizes.radius, 0.5, 30, 0.5, 'LDU', (v) => ({ radius: v }), 400),
    inner: slider(F.sizes.inner, 0.5, 30, 0.5, 'LDU', (v) => ({ inner: v }), 400),
    pitch: slider(F.sizes.pitch, 1, 80, 0.5, 'LDU', (v) => ({ pitch: v }), 4000),
    lay: slider(F.sizes.lay, 4, 200, 1, 'LDU', (v) => ({ lay: v }), 4000),
    width: slider(F.sizes.width, 0.5, 80, 0.5, 'LDU', (v) => ({ width: v }), 800),
    height: slider(F.sizes.height, 0.5, 40, 0.5, 'LDU', (v) => ({ height: v }), 800),
  };
  const outline = el<HTMLInputElement>(`<input class="ui-input" type="text" spellcheck="false" autocomplete="off" aria-label="${F.outline}">`);
  outline.addEventListener('change', () => {
    const n = (outline.value.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    if (n.length < 6 || n.length % 2) { say(F.outlineBad, true); return; }
    send({ outline: Array.from({ length: n.length / 2 }, (_v, i) => [n[i * 2] ?? 0, n[i * 2 + 1] ?? 0]) });
  });
  const linkPart = el<HTMLInputElement>(`<input class="ui-input" type="text" spellcheck="false" autocomplete="off" aria-label="${F.link}">`);
  linkPart.addEventListener('change', () => { if (linkPart.value.trim()) send({ part: linkPart.value.trim() }); });
  const axes = ['x', 'y', 'z', '-x', '-y', '-z'].map((value) => ({ value, label: value.toUpperCase() }));
  const along = selectField({ label: F.along, value: 'x', options: axes, onChange: (v) => send(v.slice(-1) === String(now?.shape['up']).slice(-1) ? { along: v, up: v.slice(-1) === 'y' ? '-z' : '-y' } : { along: v }) });
  const up = selectField({ label: F.up, value: '-y', options: axes, onChange: (v) => send(v.slice(-1) === String(now?.shape['along']).slice(-1) ? { up: v, along: v.slice(-1) === 'x' ? 'z' : 'x' } : { up: v }) });
  const button = (label: string, glyph: string, run: () => void): HTMLButtonElement => {
    const b = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${icon(glyph)}<span>${label}</span></button>`);
    b.addEventListener('click', run);
    return b;
  };
  const rewheel = button(F.rewheel, 'select', () => { pickingWheels = now?.id ?? null; void runCommand('select.clear').then(() => { say(F.rewheelSay); paint(); }); });
  const wheelsDone = button(F.wheelsDone, 'check', () => {
    const id = pickingWheels;
    const ids = docStore.state.selection.filter((i) => i !== id);
    if (!id || !ids.length) { say(F.rewheelSay, true); return; }
    pickingWheels = null;
    void runCommand('flex.set', { id, ids }).then(() => runCommand('select.set', { ids: [id] }));
  });
  let pickingWheels: string | null = null;
  const row = (label: string, control: HTMLElement | { node: HTMLElement }): HTMLElement => { const r = panelRow(label, control).node; shape.body.append(r); return r; };
  shape.body.append(said);
  const rows = {
    tension: row(F.tension, tension), hang: row(F.hang, hang), closed: row(F.closed, closed), keepLength: row(F.keepLength, keepLength), length: row(F.length, length),
    slack: row(F.slack, slack), sag: row(F.sag, sag), autoCount: row(F.autoCount, autoCount), count: row(F.count, count), link: row(F.link, linkPart), along: row(F.along, along), up: row(F.up, up), outline: row(F.outline, outline),
  };
  const sizeRows = Object.fromEntries(Object.entries(sizes).map(([k, s]) => [k, row(F.sizes[k as keyof typeof F.sizes], s)]));
  shape.body.append(rewheel);

  const spot = panelSection({ title: F.point, keep: 'flex.point' });
  const which = el('<p class="ui-flex-told"></p>');
  const onPoint = (params: Record<string, unknown>): void => { if (now) void runCommand('flex.point', { id: now.id, index: point, ...params }); };
  const nudge = (params: Record<string, unknown>): void => { if (now) void preview('flex.point_fit', { id: now.id, index: point, ...params }, show); };
  const spotSlider = (label: string, min: number, max: number, step: number, unit: string, build: (v: number) => Record<string, unknown>): ReturnType<typeof sliderField> => sliderField({ label, min, max, step, typeMin: min, typeMax: max * 10, value: 0, unit, onInput: (v) => nudge(build(v)), onChange: (v) => onPoint(build(v)) });
  const twist = spotSlider(F.twist, -360, 360, 1, '°', (v) => ({ twist: v }));
  const handles = segmented({ label: F.handle, value: 'auto', options: Object.entries(F.handleKinds).map(([value, label]) => ({ value, label })), onChange: (v) => {
    const at = now?.handles[point];
    if (v === 'auto') onPoint({ part: 'auto' });
    else if (v === 'smooth' && at?.ahead) onPoint({ part: 'ahead', to: at.ahead, split: false });
    else if (at?.back) onPoint({ part: 'back', to: at.back, split: true });
  } });
  const wheelRadius = spotSlider(F.sizes.radius, 0.5, 100, 0.5, 'LDU', (v) => ({ radius: v }));
  const wheelSide = toggleField({ label: F.outside, value: false, onChange: (on) => onPoint({ side: on ? -1 : 1 }) });
  const remove = button(F.remove, 'delete', () => { const id = now?.id; if (id) void runCommand('flex.point_remove', { id, index: point }); });
  const spotRow = (label: string, control: HTMLElement | { node: HTMLElement }): HTMLElement => { const r = panelRow(label, control).node; spot.body.append(r); return r; };
  spot.body.append(which);
  const handleRow = panelRow(F.handle, handles, { stack: true }).node;
  spot.body.append(handleRow);
  const spots = { handles: handleRow, twist: spotRow(F.twist, twist), radius: spotRow(F.sizes.radius, wheelRadius), side: spotRow(F.outside, wheelSide) };
  spot.body.append(remove);

  panel.insertBefore(make.node, status);
  panel.insertBefore(shape.node, status);
  panel.insertBefore(spot.node, status);
  panel.insertBefore(wheelsDone, status);
  hosts.hud.append(panel);

  const tell = (t: Told): void => {
    const links = t.count === undefined ? '' : ` ${fill(t.kind === 'chain' ? F.links : F.pieces, { n: t.count, least: t.least ?? t.count })}`;
    const over = t.over ? ` ${fill(F.over, { n: Math.round(t.over * 10) / 10 })}` : '';
    setText(said, `${fill(F.told, { kind: F.kinds[t.kind], studs: Math.round(t.studs * 10) / 10 })}${links}${over}`);
    say('');
  };
  const show = (t: Told | null, why?: string): void => {
    if (!t) { say(why ?? '', true); return; }
    flexEditor()?.set(drawingOf(t), point);
    tell(t);
  };

  const paint = (): void => {
    const t = now;
    setHidden(make.node, t !== null || pickingWheels !== null);
    setHidden(shape.node, t === null);
    setHidden(spot.node, t === null);
    setHidden(wheelsDone, pickingWheels === null);
    if (!t) return;
    const s = t.shape;
    const loop = LOOPS.includes(t.kind);
    const linked = LINKED.includes(t.kind);
    tell(t);
    tension.set(Math.round((s.tension ?? 0) * 100));
    hang.set(Boolean(s.hang));
    closed.set(Boolean(s.closed));
    keepLength.set(s.length !== undefined);
    length.set(Math.round(((s.length ?? t.length) / STUD) * 10) / 10);
    slack.set(s.slack ?? 0);
    sag.set(s.sag ?? 'top');
    autoCount.set(s.count === undefined);
    count.set(t.count ?? 1);
    linkPart.value = linked && document.activeElement !== linkPart ? String(s.part ?? '') : linkPart.value;
    along.set(String(s['along'] ?? 'x'));
    up.set(String(s['up'] ?? '-y'));
    if (s.outline && document.activeElement !== outline) outline.value = s.outline.map((p) => p.join(' ')).join(', ');
    for (const k of ['tension', 'hang', 'closed', 'keepLength'] as const) setHidden(rows[k], loop);
    setHidden(rows.length, loop || s.length === undefined);
    setHidden(rows.slack, !loop || s.count !== undefined);
    setHidden(rows.sag, !loop);
    setHidden(rows.autoCount, !linked);
    setHidden(rows.count, !linked || s.count === undefined);
    for (const k of ['link', 'along', 'up'] as const) setHidden(rows[k], !linked);
    setHidden(rows.outline, !s.outline);
    for (const [k, r] of Object.entries(sizeRows)) { const v = s[k]; setHidden(r, typeof v !== 'number'); if (typeof v === 'number') sizes[k]?.set(v); }
    setHidden(rewheel, !loop);
    const p = s.points?.[point];
    const w = s.wheels?.[point];
    setText(which, fill(loop ? F.whichWheel : F.whichPoint, { n: point + 1, of: t.handles.length }));
    setHidden(spots.handles, loop || Boolean(s.hang));
    setHidden(spots.twist, loop);
    setHidden(spots.radius, !loop);
    setHidden(spots.side, !loop);
    twist.set(p?.twist ?? 0);
    handles.set(p?.pull_in ? 'split' : p?.pull ? 'smooth' : 'auto');
    wheelRadius.set(w?.radius ?? 1);
    wheelSide.set(w?.side === -1);
    remove.disabled = t.handles.length <= (loop ? 1 : s.closed ? 3 : 2);
  };

  const read = async (): Promise<void> => {
    const id = workspace() === 'build' ? chosenId() : null;
    const mine = ++token;
    if (!id) {
      if (now) { now = null; flexEditor()?.set(null, -1); }
      if (open) paint();
      return;
    }
    try {
      const got = (await api.run('flex.get', { id })).result as Told;
      if (mine !== token || chosenId() !== id) return;
      if (now?.id !== id) point = 0;
      now = got;
      point = Math.min(point, got.handles.length - 1);
      if (!flexEditor()?.dragging) flexEditor()?.set(drawingOf(got), point);
    } catch {
      if (mine !== token) return;
      now = null;
      flexEditor()?.set(null, -1);
    }
    if (open) paint();
  };

  const create = async (kind: Kind): Promise<void> => {
    const params: Record<string, unknown> = { kind, colour: heldPick()?.colour ?? currentColour() };
    if (LOOPS.includes(kind)) {
      if (!docStore.state.selection.length) { say(F.needWheels, true); return; }
      params['ids'] = docStore.state.selection;
      if (cross.value()) params['cross'] = true;
    }
    if (LINKED.includes(kind)) {
      const part = linkInput.value.trim() || heldPick()?.part;
      if (!part) { say(F.needLink, true); linkInput.focus(); return; }
      params['part'] = part;
    }
    if (await runCommand('flex.make', params)) notice(fill(F.made, { kind: F.kinds[kind] }));
  };

  const drag = (index: number, part: FlexPart, to: number[] | null, done: boolean, ray?: PointerRay): void => {
    const t = now;
    if (!t) return;
    if (!to) { next = null; token++; asking = false; show(t); return; }
    if (!done) { void preview('flex.point_fit', { id: t.id, index, part, to }, show); return; }
    next = null;
    token++;
    asking = false;
    const snap = part === 'at' && ray ? { origin: ray.origin, direction: ray.dir } : {};
    void runCommand('flex.point', { id: t.id, index, part, to, ...snap }).then((ok) => { if (!ok) void read(); });
  };
  whenFlexEditor((e) => {
    e.bind({
      pick: (index) => { point = index; if (now) e.set(drawingOf(now), point); if (open) paint(); },
      drag,
      insert: (after, at) => { const id = now?.id; if (id) void runCommand('flex.point_add', { id, index: after, at }).then((ok) => { if (ok) point = after + 1; }); },
    });
    void read();
  });

  const setOpen = (on: boolean): void => {
    open = on;
    setHidden(panel, !on);
    if (!on) { pickingWheels = null; return; }
    document.dispatchEvent(new CustomEvent('fb-hud-panel', { detail: 'flex' }));
    say('');
    paint();
    void read();
  };
  opener = () => {
    if (workspace() !== 'build') openWorkspace('build');
    setOpen(!open);
  };
  document.addEventListener('fb-hud-panel', (e) => { if (open && (e as CustomEvent<string>).detail !== 'flex') setOpen(false); });
  onWorkspace((id) => { if (open && id !== 'build') setOpen(false); void read(); });
  panel.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.ui-flex-close')) setOpen(false); });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } });
  docStore.onChange(() => { void read(); });
});

commands.add({ id: 'flex.panel', title: F.cmd.title, summary: F.cmd.summary, group: S.group.edit, icon: 'flex_hose', keys: 'Alt+F', run: () => opener?.() });
