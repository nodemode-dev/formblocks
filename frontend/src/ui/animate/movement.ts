import { api } from '../../io/api';
import type { Movement, MoveKey } from '../../view/anim-types';
import { docStore } from '../doc-store';
import { el, patchList, setAttr, setClass, setHidden, setText } from '../dom';
import { XT } from '../extra-strings';
import { icon } from '../icons';
import { notice, noticeError } from '../notice';
import { panelRow, panelSection, selectField, sliderField } from '../panel-parts';
import { runCommand } from '../run';
import { fill } from '../strings';
import { headAt, playing, recording as filming, seek, stopStage } from './stage';
import { edit, flush, onStudio, openSaved, studio } from './studio';
import { secs } from './time';

const X = XT.move;
const AXES = ['X', 'Y', 'Z'];
interface Told { recording: boolean; animation_id?: string }

/** The key that is chosen in the lane or the panel: a movement's id and the time of one of its keys. */
let chosen: { move: string; at: number } | null = null;
let recording = false;
const watchers = new Set<() => void>();
const tell = (): void => { for (const fn of watchers) fn(); };

export const moves = (): Movement[] => studio.anim?.moves ?? [];
export const chosenKey = (): { move: string; at: number } | null => chosen;
export function onMovement(fn: () => void): void { watchers.add(fn); }

const found = (): { move: Movement; key: MoveKey } | null => {
  const move = moves().find((m) => m.id === chosen?.move);
  const key = move?.keys.find((k) => Math.abs(k.at - (chosen?.at ?? -1)) < 1e-3);
  return move && key ? { move, key } : null;
};

export function chooseKey(move: string, at: number, go = true): void {
  chosen = { move, at };
  if (go && !recording) seek(at);
  tell();
}

export function editKey(fn: (k: MoveKey, m: Movement) => void): void {
  const now = chosen;
  if (!now) return;
  edit((a) => {
    const move = a.moves?.find((m) => m.id === now.move);
    const key = move?.keys.find((k) => Math.abs(k.at - now.at) < 1e-3);
    if (!move || !key) return;
    fn(key, move);
    move.keys.sort((x, y) => x.at - y.at);
    chosen = { move: move.id, at: key.at };
  });
  tell();
}

export function removeKey(): void {
  const at = found();
  if (!at) return;
  edit((a) => {
    for (const m of a.moves ?? []) if (m.id === at.move.id) m.keys = m.keys.filter((k) => Math.abs(k.at - at.key.at) >= 1e-3);
    a.moves = (a.moves ?? []).filter((m) => m.keys.length);
  });
  chosen = null;
  tell();
}

export const partsWord = (m: Movement): string => (m.parts.length === 1 ? X.onePart : fill(X.parts, { n: m.parts.length }));

async function ask(): Promise<void> {
  try {
    const now = (await api.run('anim.record_state')).result as Told;
    if (now.recording !== recording) { recording = now.recording; tell(); }
  } catch { recording = false; }
}

/** The panel that records how parts move and shows what each key holds. */
export function mountMovement(host: HTMLElement): void {
  const box = el('<div class="ui-pp"><div class="ui-pp-scroll"></div></div>');
  const scroll = box.firstElementChild as HTMLElement;
  const says = el('<p class="ui-note an-rec-note" role="status"></p>');
  const button = (label: string, glyph: string, kind: string, run: () => void): HTMLButtonElement => {
    const b = el<HTMLButtonElement>(`<button class="ui-btn ${kind}" type="button">${icon(glyph)}<span>${label}</span></button>`);
    b.addEventListener('click', run);
    return b;
  };
  const eases = (label: string, on: (v: string) => void): ReturnType<typeof selectField<string>> => selectField({ label, value: 'linear', options: Object.entries(X.eases).map(([value, text]) => ({ value, label: text })), onChange: on });
  let at = 1;
  let ease = 'linear';
  let busy = false;
  const once = (fn: () => Promise<void>) => (): void => {
    if (busy) return;
    busy = true;
    void fn().catch(noticeError).finally(() => { busy = false; void ask(); paint(); });
  };
  const time = sliderField({ label: X.at, min: 0, max: 30, step: 0.1, typeMin: 0, typeMax: 3600, value: at, unit: 's', onChange: (v) => { at = v; } });
  const gap = sliderField({ label: X.next, min: 0.1, max: 5, step: 0.1, typeMin: 0.01, typeMax: 600, value: 1, unit: 's', first: 1, onChange: () => undefined });
  const way = eases(X.ease, (v) => { ease = v; });
  const start = button(X.record, 'record', 'ui-btn-primary', once(async () => {
    const from = headAt();
    stopStage();
    await flush();
    const now = (await api.run('anim.record_start', { ...(studio.anim?.id ? { animation: studio.anim.id } : {}), at: from })).result as Told;
    recording = now.recording;
    at = Math.round((from + gap.value()) * 100) / 100;
    time.set(at);
    if (now.animation_id) await openSaved(now.animation_id);
  }));
  start.title = X.recordHint;
  const keep = button(X.addKey, 'keyframe', 'ui-btn-primary', once(async () => {
    if (!(await runCommand('anim.record_key', { at, ease }))) return;
    notice(fill(X.kept, { time: secs(at) }));
    at = Math.round((at + gap.value()) * 100) / 100;
    time.set(at);
  }));
  const finish = button(X.finish, 'check', '', once(async () => { if (await runCommand('anim.record_stop')) { recording = false; seek(0); } }));
  const rows = el('<div class="an-rec-rows"></div>');
  rows.append(panelRow(X.at, time).node, panelRow(X.next, gap).node, panelRow(X.ease, way).node);
  const acts = el('<div class="an-rec-acts"></div>');
  acts.append(start, keep, finish);
  const record = panelSection({ title: X.title, keep: 'anim.record' });
  record.body.append(says, rows, acts);

  const list = el('<div class="an-keys" role="listbox"></div>');
  setAttr(list, 'aria-label', X.keysTitle);
  list.addEventListener('click', (e) => {
    const key = (e.target as Element).closest<HTMLElement>('.an-key-row')?.dataset.key?.split('|');
    if (key?.[0]) chooseKey(key[0], Number(key[1]));
  });
  const keyAt = sliderField({ label: X.at, min: 0, max: 30, step: 0.1, typeMin: 0, typeMax: 3600, value: 0, unit: 's', onChange: (v) => editKey((k, m) => { if (!m.keys.some((o) => o !== k && Math.abs(o.at - v) < 1e-3)) k.at = v; }) });
  const keyEase = eases(X.ease, (v) => editKey((k) => { k.ease = v as MoveKey['ease']; }));
  const angle = sliderField({ label: X.angle, min: -360, max: 360, step: 1, typeMin: -360000, typeMax: 360000, value: 0, unit: '°', first: 0, onChange: (v) => editKey((k) => { k.angle = v; }) });
  const shifts = AXES.map((name, i) => sliderField({ label: `${X.shift}: ${fill(X.axis, { axis: name })}`, min: -400, max: 400, step: 1, typeMin: -100000, typeMax: 100000, value: 0, first: 0, onChange: (v) => editKey((k) => { k.shift = k.shift.map((o, n) => (n === i ? (i === 1 ? -v : v) + 0 : o)); }) }));
  const one = el('<div class="an-key-one"></div>');
  const pick = button(X.select, 'select', '', () => { const f = found(); if (f) void runCommand('select.set', { ids: f.move.parts }); });
  const drop = button(X.removeKey, 'delete', '', removeKey);
  const dropAll = button(X.removeMove, 'delete', '', () => { const id = found()?.move.id; edit((a) => { a.moves = (a.moves ?? []).filter((m) => m.id !== id); }); chosen = null; tell(); });
  const more = el('<div class="an-rec-acts"></div>');
  more.append(pick, drop, dropAll);
  one.append(panelRow(X.at, keyAt).node, panelRow(X.ease, keyEase).node, panelRow(X.angle, angle).node, ...shifts.map((s, i) => panelRow(`${X.shift} ${AXES[i] ?? ''}`, s).node), more);
  const keys = panelSection({ title: X.keysTitle, keep: 'anim.keys' });
  keys.body.append(list, one);
  scroll.append(record.node, keys.node);
  host.append(box);

  function paint(): void {
    setText(says, recording ? X.recording : X.none);
    setClass(says, 'is-recording', recording);
    setHidden(rows, !recording);
    setHidden(start, recording);
    setHidden(keep, !recording);
    setHidden(finish, !recording);
    start.disabled = filming() || !docStore.placements.size;
    const all = moves().flatMap((m) => m.keys.map((k) => ({ m, k }))).sort((a, b) => a.k.at - b.k.at);
    setHidden(keys.node, !all.length);
    patchList(list, all, {
      key: ({ m, k }) => `${m.id}|${k.at}`,
      create: () => el('<button class="an-key-row" type="button" role="option"><b></b><span></span><i></i></button>'),
      update: (n, { m, k }) => {
        const [when, who, what] = Array.from(n.children) as [HTMLElement, HTMLElement, HTMLElement];
        setText(when, `${secs(k.at)} s`);
        setText(who, partsWord(m));
        setText(what, X.eases[k.ease] ?? k.ease);
        const on = chosen?.move === m.id && Math.abs(chosen.at - k.at) < 1e-3;
        setClass(n, 'is-on', on);
        setAttr(n, 'aria-selected', String(on));
      },
    });
    const now = found();
    setHidden(one, !now);
    if (!now) return;
    keyAt.set(now.key.at);
    keyEase.set(now.key.ease);
    angle.set(now.key.angle);
    shifts.forEach((s, i) => s.set((i === 1 ? -1 : 1) * (now.key.shift[i] ?? 0) + 0));
  }
  onStudio(paint);
  onMovement(paint);
  paint();
  void ask();
}

/** The timeline's lane of keys: a click goes to one, a drag gives it another time. */
export function keyLane(lane: HTMLElement, x: (t: number) => number, scale: () => number): () => void {
  let drag: { id: number; from: number; x: number; went: boolean } | null = null;
  lane.addEventListener('pointerdown', (e) => {
    const n = (e.target as Element).closest<HTMLElement>('.an-dot');
    if (!n || e.button !== 0 || playing() || filming()) return;
    e.stopPropagation();
    const [move, at] = (n.dataset.key ?? '|').split('|');
    chooseKey(move ?? '', Number(at));
    n.focus({ preventScroll: true });
    lane.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, from: Number(at), x: e.clientX, went: false };
  });
  const timeOf = (clientX: number): number => (drag ? Math.max(0, Math.round((drag.from + (clientX - drag.x) / scale()) * 10) / 10) : 0);
  lane.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    e.stopPropagation();
    drag.went ||= Math.abs(e.clientX - drag.x) > 3;
    const n = chosen ? lane.querySelector<HTMLElement>(`.an-dot[data-key="${chosen.move}|${chosen.at}"]`) : null;
    if (drag.went && n) n.style.transform = `translateX(${x(timeOf(e.clientX)).toFixed(1)}px)`;
  });
  const end = (e: PointerEvent): void => {
    if (!drag || e.pointerId !== drag.id) return;
    e.stopPropagation();
    const to = timeOf(e.clientX);
    const went = drag.went && e.type === 'pointerup';
    drag = null;
    if (went) editKey((k, m) => { if (!m.keys.some((o) => o !== k && Math.abs(o.at - to) < 1e-3)) k.at = to; });
    paint();
  };
  lane.addEventListener('pointerup', end);
  lane.addEventListener('pointercancel', end);
  lane.addEventListener('keydown', (e) => {
    if (!(e.target as Element).closest('.an-dot') || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
    e.preventDefault();
    e.stopPropagation();
    removeKey();
  });
  const paint = (): void => {
    if (drag?.went) return;
    patchList(lane, moves().flatMap((m) => m.keys.map((k) => ({ m, k }))), {
      key: ({ m, k }) => `${m.id}|${k.at}`,
      create: () => el('<button class="an-dot" type="button"><i></i></button>'),
      update: (n, { m, k }) => {
        n.style.transform = `translateX(${x(k.at).toFixed(1)}px)`;
        const says = fill(X.keySays, { parts: partsWord(m), time: secs(k.at) });
        setAttr(n, 'aria-label', says);
        setAttr(n, 'title', says);
        setClass(n, 'is-on', chosen?.move === m.id && Math.abs(chosen.at - k.at) < 1e-3);
      },
    });
  };
  onMovement(paint);
  return paint;
}
