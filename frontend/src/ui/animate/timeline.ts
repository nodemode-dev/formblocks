import type { Animation, CameraItem, CameraSource, Clip } from '../../view/anim-types';
import { AN } from '../anim-strings';
import { el, escapeHtml, isMac, patchList, q, setAttr, setClass, setDisabled, setHidden, setHtml, setText, setTitle } from '../dom';
import { HS } from '../hide-strings';
import { icon } from '../icons';
import { timelineFrame } from '../panel-parts';
import { openRowMenu, rule, type RowAction } from '../row-menu';
import { S, fill } from '../strings';
import { SM } from '../submodel-strings';
import { XT } from '../extra-strings';
import { bindDrop } from './drag';
import { keyLane } from './movement';
import { moveIcon, moveName, scopeName, time, typeIcon } from './names';
import { linkSpeed, setLinkSpeed, setLoop } from './player-link';
import { headAt, onStage, playFrom, playing, previewing, recording, seek, staged, stopStage, toggle } from './stage';
import { addMove, canRemove, canSplit, choose, duplicateAnimation, duplicatePick, edit, editClip, editMove, follow, freeStart, layout, moveClip, nameOf, onStudio, openAnimation, removeAnimation, removePick, show, splitPick, studio, type Pick } from './studio';
import { secs, tenth, type Slot } from './time';

export interface TimelineActions { movement(): void; library(): void; newOne(): void; rename(): void; video(): void }

const T = AN.timeline;
const PAD = 12;
const SCALE_MOST = 200;
const TICKS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
const TICK_ROOM = 52;
const SNAP = 7;
const SPEEDS = ['0.25', '0.5', '1', '1.5', '2', '3', '4'];

const button = (id: string, glyph: string, label: string): string => `<button class="ui-icon-btn" type="button" data-a="${id}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${icon(glyph)}</button>`;
const copyOf = (a: Animation): Animation => JSON.parse(JSON.stringify(a)) as Animation;

interface Drag { pointer: number; kind: 'head' | 'move' | 'start' | 'end' | 'hold'; id: string; camera: boolean; x: number; base: Animation; slots: Slot[]; last: Animation; to: number; went: boolean }

export function mountTimeline(host: HTMLElement, acts: TimelineActions): void {
  const tl = timelineFrame({ label: T.title });
  const tools = [['left', 'chevronLeft', T.left], ['right', 'chevronRight', T.right], ['split', 'split', T.split], ['copy', 'duplicate', S.edit.duplicate.title], ['remove', 'delete', HS.contextMenu.del]] as const;
  tl.node.classList.add('an-tl');
  tl.start.innerHTML = `<button class="ui-btn an-pick" type="button" data-a="pick" aria-haspopup="menu" title="${T.pick}">${icon('wsAnimate')}<span class="an-pick-name" data-no-i18n></span>${icon('chevronDown')}</button>${button('new', 'add', T.newOne)}`;
  tl.middle.innerHTML = `${button('restart', 'first', S.play.restart)}<button class="ui-icon-btn an-play" type="button" data-a="play"></button>${button('stop', 'stop', T.stop)}${button('loop', 'loop', S.play.loop)}<span class="an-clock"><b></b><span></span></span>`;
  tl.end.innerHTML = `<select class="ui-input an-speed" aria-label="${S.play.speed}" title="${S.play.speed}">${SPEEDS.map((v) => `<option value="${v}">${v}x</option>`).join('')}</select><button class="ui-btn an-video" type="button" data-a="video" title="${escapeHtml(T.save)}">${icon('exportVideo')}<span>${escapeHtml(T.save)}</span></button>`;
  tl.names.innerHTML = `<div class="an-name-ruler"></div><div class="an-name an-row-clips"><span class="an-name-icon">${icon('clip')}</span><span class="an-name-text">${T.clips}</span>${button('add-clip', 'add', T.addClip)}</div><div class="an-name an-row-camera"><span class="an-name-icon">${icon('camera')}</span><span class="an-name-text">${T.camera}</span>${button('add-move', 'add', T.addCamera)}</div><div class="an-name an-row-keys"><span class="an-name-icon">${icon('keyframe')}</span><span class="an-name-text">${XT.move.lane}</span>${button('movement', 'record', XT.move.record)}</div>`;
  tl.tracks.innerHTML = `<div class="an-lanes"><div class="an-ruler"></div><div class="an-lane an-row-clips" role="listbox" aria-orientation="horizontal" aria-label="${T.clips}"></div><div class="an-lane an-row-camera" role="listbox" aria-orientation="horizontal" aria-label="${T.camera}"></div><div class="an-lane an-row-keys" role="group" aria-label="${XT.move.lane}"></div><p class="an-empty an-empty-clips">${T.noClips}</p><p class="an-empty an-empty-camera">${T.noCamera}</p><div class="an-mark" hidden></div><div class="an-head" role="slider" tabindex="0" aria-label="${S.play.scrub}" aria-valuemin="0"><span></span></div></div>`;
  tl.foot.innerHTML = `<div class="an-tools" role="toolbar" aria-label="${T.title}"><div class="an-tools-pick">${tools.map(([id, glyph, label]) => `<button class="ui-btn an-tool" type="button" data-a="${id}" title="${escapeHtml(id === 'split' ? T.splitHint : label)}" aria-label="${escapeHtml(label)}">${icon(glyph)}<span>${escapeHtml(label)}</span></button>`).join('')}</div><div class="an-zoom">${button('out', 'minimize', T.zoomOut)}${button('fit', 'fit', T.fit)}${button('in', 'add', T.zoomIn)}</div></div>`;
  const lanes = q(tl.tracks, '.an-lanes');
  const ruler = q(lanes, '.an-ruler');
  const clipLane = q(lanes, '.an-lane.an-row-clips');
  const moveLane = q(lanes, '.an-lane.an-row-camera');
  const mark = q(lanes, '.an-mark');
  const head = q(lanes, '.an-head');
  const speed = q<HTMLSelectElement>(tl.end, '.an-speed');
  const get = (id: string): HTMLButtonElement => q<HTMLButtonElement>(tl.node, `[data-a="${id}"]`);
  const at = (id: string): HTMLElement | null => lanes.querySelector<HTMLElement>(`.an-block[data-key="${id}"]`);

  let scale = 40;
  let fit = true;
  let width = 0;
  let slots: Slot[] = [];
  let whole = 0;
  let drag: Drag | null = null;
  const x = (t: number): number => PAD + t * scale;
  const paintKeys = keyLane(q(lanes, '.an-lane.an-row-keys'), x, () => scale);
  const place = (n: HTMLElement, from: number, long: number): void => {
    n.style.transform = `translateX(${x(from).toFixed(1)}px)`;
    n.style.width = `${Math.max(10, long * scale - 2).toFixed(1)}px`;
  };

  const block = (kind: 'clip' | 'camera'): HTMLElement => el(`<div class="an-block is-${kind}" role="option" tabindex="-1" data-kind="${kind}"><span class="an-block-join"></span><span class="an-block-in"><span class="an-block-icon"></span><span class="an-block-text"><span class="an-block-name" data-no-i18n></span><span class="an-block-sub"></span></span></span>${kind === 'camera' ? '<i class="an-edge is-start" data-edge="start"></i>' : ''}<i class="an-edge is-end" data-edge="end" title="${T.length}"></i></div>`);
  const chosen = (kind: Pick['what'], id: string): boolean => studio.pick.what === kind && 'id' in studio.pick && studio.pick.id === id;
  const dress = (n: HTMLElement, kind: 'clip' | 'camera', id: string, glyph: string, name: string, sub: string, says: string): void => {
    setHtml(q(n, '.an-block-icon'), icon(glyph), glyph);
    setText(q(n, '.an-block-name'), name);
    setText(q(n, '.an-block-sub'), sub);
    setAttr(n, 'aria-label', says);
    setTitle(n, says);
    const on = chosen(kind, id);
    setClass(n, 'is-on', on);
    setAttr(n, 'aria-selected', String(on));
  };

  const clock = (): void => {
    const total = whole;
    setText(q(tl.middle, '.an-clock b'), secs(headAt()));
    setText(q(tl.middle, '.an-clock span'), ` / ${time(total)}`);
    head.style.transform = `translateX(${x(headAt()).toFixed(1)}px)`;
    setAttr(head, 'aria-valuemax', secs(total));
    setAttr(head, 'aria-valuenow', secs(headAt()));
    const on = playing();
    const play = get('play');
    setHtml(play, icon(on ? 'pause' : 'play'), on ? 'pause' : 'play');
    setTitle(play, `${on ? S.play.pause : S.play.play} · ${S.keys.Space}`);
    setAttr(play, 'aria-label', on ? S.play.pause : S.play.play);
    setDisabled(get('stop'), !staged() && !previewing());
    setClass(tl.node, 'is-recording', recording());
    speed.value = SPEEDS.find((v) => Number(v) >= linkSpeed()) ?? '4';
    if (on && !drag) {
      const left = tl.tracks.scrollLeft;
      const px = x(headAt());
      if (px < left || px > left + tl.tracks.clientWidth - PAD * 2) tl.tracks.scrollLeft = Math.max(0, px - PAD * 2);
    }
    for (const s of slots) setClass(at(s.id), 'is-now', staged() && headAt() >= s.start && headAt() < s.end);
  };

  const paint = (): void => {
    const a = studio.anim;
    const now = layout();
    slots = now.clips;
    whole = now.total;
    const total = Math.max(1, now.total);
    width = tl.tracks.clientWidth || width;
    if (fit && width && (!drag || drag.kind === 'head')) scale = Math.min(SCALE_MOST, Math.max(1, (width - PAD * 2) / total));
    lanes.style.width = `${Math.max(width, x(total) + PAD).toFixed(0)}px`;
    const step = TICKS.find((s) => s * scale >= TICK_ROOM) ?? 600;
    const ticks = a ? Array.from({ length: Math.min(400, Math.floor(Math.max(total, (width - PAD * 3) / scale) / step) + 1) }, (_, i) => i * step) : [];
    patchList(ruler, ticks, {
      key: (t) => String(tenth(t)),
      create: () => el('<span class="an-tick"></span>'),
      update: (n, t) => {
        setText(n, t >= 60 && step >= 1 ? `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}` : `${tenth(t)}s`);
        n.style.transform = `translateX(${x(t).toFixed(1)}px)`;
        setClass(n, 'is-late', t > now.total + 0.01);
      },
    });
    const clips: Array<Clip | null> = a?.clips.length ? [...a.clips, null] : [];
    patchList(clipLane, clips, {
      key: (c) => c?.id ?? 'end',
      create: (c) => (c ? block('clip') : el(`<div class="an-end" title="${T.endHint}"><span>${T.end}</span><i class="an-edge is-end" data-edge="end" title="${T.length}"></i></div>`)),
      update: (n, c) => {
        if (!c) {
          place(n, now.content, a?.endHold ?? 0);
          return;
        }
        const i = a?.clips.indexOf(c) ?? 0;
        const s = slots[i];
        if (!s) return;
        const long = time(s.end - s.start);
        dress(n, 'clip', c.id, typeIcon(c.type), nameOf(c.type), `${long} · ${scopeName(c)}`, fill(T.clipSays, { name: nameOf(c.type), n: i + 1, of: a?.clips.length ?? 0, scope: scopeName(c), time: long }));
        place(n, s.start, s.end - s.start);
        n.style.setProperty('--an-delay', `${(s.delay * scale).toFixed(1)}px`);
        n.style.setProperty('--an-hold', `${(s.hold * scale).toFixed(1)}px`);
        const join = i > 0 && c.join.how !== 'cut' && c.join.seconds > 0 ? c.join.how : '';
        const j = q(n, '.an-block-join');
        setHtml(j, join ? icon(join === 'fade' ? 'joinFade' : 'joinOverlap') : '', join);
        setHidden(j, !join);
        n.style.setProperty('--an-join', join ? `${(c.join.seconds * scale).toFixed(1)}px` : '0px');
        setClass(n, 'is-back', c.reverse);
      },
    });
    patchList(moveLane, a?.camera ?? [], {
      key: (m) => m.id,
      create: () => block('camera'),
      update: (n, m) => {
        const long = time(m.length);
        dress(n, 'camera', m.id, moveIcon(m.source.kind), moveName(m), long, fill(T.cameraSays, { name: moveName(m), start: time(m.start), time: long }));
        place(n, m.start, m.length);
        setHidden(q(n, '.an-block-join'), true);
      },
    });
    paintKeys();
    for (const [lane, kind] of [[clipLane, 'clip'], [moveLane, 'camera']] as const) {
      const all = Array.from(lane.querySelectorAll<HTMLElement>('.an-block'));
      const on = all.find((n) => chosen(kind, n.dataset.key ?? '')) ?? all[0];
      for (const n of all) if (n.tabIndex !== (n === on ? 0 : -1)) n.tabIndex = n === on ? 0 : -1;
    }
    setHidden(q(tl.tracks, '.an-empty-clips'), !!a?.clips.length);
    setHidden(q(tl.tracks, '.an-empty-camera'), !a?.clips.length || a.camera.length > 0);
    setHidden(head, !a?.clips.length);
    setText(q(tl.start, '.an-pick-name'), a?.name ?? T.newOne);
    setClass(get('loop'), 'is-on', a?.loop === true);
    setAttr(get('loop'), 'aria-pressed', String(a?.loop === true));
    const p = studio.pick;
    const i = p.what === 'clip' && a ? a.clips.findIndex((c) => c.id === p.id) : -1;
    setDisabled(get('left'), p.what === 'none' || (p.what === 'clip' && i <= 0) || (p.what === 'camera' && (a?.camera.find((m) => m.id === p.id)?.start ?? 0) <= 0));
    setDisabled(get('right'), p.what === 'none' || (p.what === 'clip' && i >= (a?.clips.length ?? 0) - 1));
    setDisabled(get('split'), !canSplit());
    setDisabled(get('copy'), p.what === 'none');
    setDisabled(get('remove'), !canRemove());
    for (const id of ['play', 'restart', 'loop', 'video', 'add-move']) setDisabled(get(id), !a?.clips.length);
    clock();
  };

  const zoom = (by: number): void => {
    const middle = headAt();
    const px = x(middle) - tl.tracks.scrollLeft;
    fit = false;
    scale = Math.min(SCALE_MOST, Math.max((width - PAD * 2) / Math.max(1, layout().total) / 2, scale * by));
    paint();
    tl.tracks.scrollLeft = Math.max(0, x(middle) - Math.min(Math.max(px, PAD), width - PAD));
  };

  const refocus = (): void => { const p = studio.pick; if (p.what !== 'none') at(p.id)?.focus({ preventScroll: true }); };
  const shift = (by: number, small = false): void => {
    const p = studio.pick;
    if (p.what === 'clip') moveClip(p.id, (studio.anim?.clips.findIndex((c) => c.id === p.id) ?? 0) + by);
    else if (p.what === 'camera') editMove(p.id, (m) => { m.start = tenth(freeStart(Math.max(0, m.start + by * (small ? 0.1 : 0.5)), m.length, (studio.anim?.camera ?? []).filter((o) => o.id !== p.id))); });
    refocus();
  };
  const roomFor = (m: CameraItem, among: CameraItem[], length: number): number => tenth(Math.min(600, Math.min(Infinity, ...among.filter((o) => o.id !== m.id && o.start >= m.start + 0.01).map((o) => o.start)) - m.start, Math.max(0.3, length)));
  const longer = (by: number): void => {
    const p = studio.pick;
    if (p.what === 'clip') {
      const s = slots.find((o) => o.id === p.id);
      editClip(p.id, (c) => { c.length = tenth(Math.min(600, Math.max(0.2, ((s?.play ?? 1) + by) * c.speed))); });
    }
    if (p.what === 'camera') editMove(p.id, (m) => { m.length = roomFor(m, studio.anim?.camera ?? [], m.length + by); });
  };

  const pickMenu = (from: HTMLElement): void => {
    const r = from.getBoundingClientRect();
    const some = !!studio.anim;
    openRowMenu([
      ...studio.list.map((a): RowAction => ({ id: `a:${a.id}`, label: a.name, icon: a.id === studio.anim?.id ? 'check' : 'blank', on: a.id === studio.anim?.id, run: () => { void openAnimation(a.id); } })),
      ...(studio.list.length ? [rule('new')] : []),
      { id: 'new', label: T.newOne, icon: 'add', run: acts.newOne },
      { id: 'rename', label: SM.renameButton, icon: 'rename', enabled: some, run: acts.rename },
      { id: 'copy', label: S.edit.duplicate.title, icon: 'duplicate', enabled: some, run: duplicateAnimation },
      { id: 'delete', label: HS.contextMenu.del, icon: 'delete', enabled: some, run: () => { void removeAnimation(); } },
    ], { x: r.left, y: r.top, above: true }, from, T.pick);
  };
  const moveMenu = (from: HTMLElement): void => {
    const r = from.getBoundingClientRect();
    const K = AN.move.kinds;
    const add = (source: CameraSource, length?: number) => (): void => { addMove(source, length, headAt()); refocus(); };
    openRowMenu([
      { id: 'orbit', label: K.orbit, icon: moveIcon('orbit'), run: add({ kind: 'orbit', turns: 1, height: 25, distance: 1 }) },
      { id: 'follow', label: K.follow, icon: moveIcon('follow'), run: add({ kind: 'follow', distance: 1.5 }) },
      { id: 'free', label: K.free, icon: moveIcon('free'), run: add({ kind: 'free' }) },
      rule('views'),
      ...(studio.views.length ? studio.views.map((v): RowAction => ({ id: `v:${v.name}`, label: v.name, icon: moveIcon('view'), run: add({ kind: 'view', view: v.name }, 2) })) : [{ id: 'view', label: K.view, icon: moveIcon('view'), enabled: false, hint: AN.move.noViews, run: () => undefined }]),
      ...(studio.paths.length ? studio.paths.map((p): RowAction => ({ id: `p:${p.id}`, label: p.name, icon: moveIcon('path'), run: add({ kind: 'path', path: p.id }, (p as { seconds?: number }).seconds) })) : [{ id: 'path', label: K.path, icon: moveIcon('path'), enabled: false, hint: AN.move.noPaths, run: () => undefined }]),
    ], { x: r.left, y: r.top, above: true }, from, T.addCamera);
  };

  const does: Record<string, (b: HTMLElement) => void> = {
    pick: pickMenu, new: acts.newOne, play: toggle, restart: () => playFrom(0), stop: stopStage, video: acts.video,
    loop: () => { edit((a) => { a.loop = !a.loop; }); setLoop(studio.anim?.loop === true); },
    'add-clip': acts.library, 'add-move': moveMenu, movement: acts.movement,
    left: () => shift(-1), right: () => shift(1), split: () => splitPick(headAt()), copy: duplicatePick, remove: () => { removePick(); refocus(); },
    out: () => zoom(1 / 1.5), in: () => zoom(1.5), fit: () => { fit = true; paint(); tl.tracks.scrollLeft = 0; },
  };
  tl.node.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-a]');
    if (b && !b.disabled) does[b.dataset.a ?? '']?.(b);
  });
  speed.addEventListener('change', () => setLinkSpeed(Number(speed.value)));

  const secondsAt = (clientX: number): number => (clientX - lanes.getBoundingClientRect().left - PAD) / scale;
  const placeAt = (clientX: number): number => { const t = secondsAt(clientX); return slots.filter((s) => (s.start + s.end) / 2 < t).length; };
  const showMark = (i: number | null): void => {
    setHidden(mark, i === null);
    if (i === null) return;
    const t = i < slots.length ? slots[i]?.start ?? 0 : slots[slots.length - 1]?.end ?? 0;
    mark.style.transform = `translateX(${x(t).toFixed(1)}px)`;
  };
  bindDrop({
    at: (cx, cy) => { const r = tl.tracks.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom ? placeAt(cx) : null; },
    mark: (i) => { showMark(i); setClass(tl.node, 'is-dropping', i !== null); },
  });

  const snap = (t: number, d: Drag): number => {
    const moves = d.base.camera.filter((m) => m.id !== d.id);
    const points = [0, headAt(), ...d.slots.filter((s) => s.id !== d.id).flatMap((s) => [s.start, s.end]), ...moves.flatMap((m) => [m.start, m.start + m.length])];
    let best = t;
    let gap = SNAP / scale;
    for (const p of points) if (Math.abs(p - t) < gap) { gap = Math.abs(p - t); best = p; }
    return best;
  };

  lanes.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag || !studio.anim || recording()) return;
    const t = e.target as Element;
    const n = t.closest<HTMLElement>('.an-block');
    const edge = t.closest<HTMLElement>('[data-edge]')?.dataset.edge;
    const base = copyOf(studio.anim);
    const start = (kind: Drag['kind'], id: string): void => {
      drag = { pointer: e.pointerId, kind, id, camera: n?.dataset.kind === 'camera', x: e.clientX, base, slots, last: base, to: 0, went: false };
      lanes.setPointerCapture(e.pointerId);
    };
    if (n) {
      const id = n.dataset.key ?? '';
      const was = n.classList.contains('is-on');
      choose({ what: n.dataset.kind === 'camera' ? 'camera' : 'clip', id });
      n.focus({ preventScroll: true });
      if (e.pointerType === 'touch' && !was) return;
      e.preventDefault();
      start(edge === 'end' ? 'end' : edge === 'start' ? 'start' : 'move', id);
      return;
    }
    const scrub = t.closest('.an-ruler, .an-head');
    if (!scrub) choose({ what: 'none' });
    if (t.closest('.an-end')) { if (edge) { e.preventDefault(); start('hold', ''); } return; }
    if (e.pointerType === 'touch' && !scrub) return;
    e.preventDefault();
    head.focus({ preventScroll: true });
    start('head', '');
    seek(secondsAt(e.clientX));
  });
  lanes.addEventListener('pointermove', (e) => {
    const d = drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (d.kind === 'head') { seek(secondsAt(e.clientX)); return; }
    if (!d.went && Math.abs(e.clientX - d.x) < 4) return;
    const by = (e.clientX - d.x) / scale;
    d.went = true;
    setClass(lanes, 'is-dragging', true);
    if (d.kind === 'move' && !d.camera) {
      const n = at(d.id);
      const s = slots.find((o) => o.id === d.id);
      if (n && s) { n.style.transform = `translateX(${(x(s.start) + e.clientX - d.x).toFixed(1)}px)`; setClass(n, 'is-held', true); }
      d.to = placeAt(e.clientX);
      showMark(d.to);
      return;
    }
    const next = copyOf(d.base);
    if (d.kind === 'hold') next.endHold = tenth(Math.min(60, Math.max(0, d.base.endHold + by)));
    else if (!d.camera) {
      const c = next.clips.find((o) => o.id === d.id);
      const was = d.slots.find((o) => o.id === d.id);
      if (!c || !was) return;
      c.length = tenth(Math.min(600, Math.max(0.2, (snap(was.end + by, d) - was.end + was.play) * c.speed)));
      follow(d.base, next);
    } else {
      const m = next.camera.find((o) => o.id === d.id);
      const from = d.base.camera.find((o) => o.id === d.id);
      if (!m || !from) return;
      const others = d.base.camera.filter((o) => o.id !== d.id);
      const stop = from.start + from.length;
      if (d.kind === 'move') {
        const want = from.start + by;
        const early = snap(want, d);
        m.start = tenth(freeStart(Math.max(0, early !== want ? early : snap(stop + by, d) - from.length), m.length, others));
      } else if (d.kind === 'end') m.length = roomFor(from, others, snap(stop + by, d) - from.start);
      else {
        const before = Math.max(0, ...others.filter((o) => o.start < from.start).map((o) => o.start + o.length));
        m.start = tenth(Math.min(stop - 0.3, Math.max(before, snap(from.start + by, d))));
        m.length = tenth(stop - m.start);
      }
    }
    d.last = next;
    show(next);
  });
  const finish = (keep: boolean): void => {
    const d = drag;
    if (!d) return;
    drag = null;
    setClass(lanes, 'is-dragging', false);
    showMark(null);
    if (d.kind === 'head') return;
    setClass(at(d.id), 'is-held', false);
    if (d.kind === 'move' && !d.camera) {
      const from = d.base.clips.findIndex((c) => c.id === d.id);
      const to = d.to > from ? d.to - 1 : d.to;
      if (keep && d.went && to !== from) moveClip(d.id, to);
      else paint();
      refocus();
      return;
    }
    if (!d.went) return;
    show(d.base);
    if (keep) edit((a) => { Object.assign(a, d.last); a.camera.sort((m, n) => m.start - n.start); });
  };
  lanes.addEventListener('pointerup', (e) => { if (e.pointerId === drag?.pointer) finish(true); });
  lanes.addEventListener('pointercancel', () => finish(false));

  lanes.addEventListener('keydown', (e) => {
    const n = (e.target as Element).closest<HTMLElement>('.an-block');
    const mod = isMac ? e.metaKey : e.ctrlKey;
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (e.key === 'Escape' && drag) finish(false);
    else if (!n) {
      if (e.target !== head || mod || e.altKey) return;
      if (by) seek(headAt() + by * (e.shiftKey ? 1 : 0.1));
      else if (e.key === 'Home') seek(0);
      else if (e.key === 'End') seek(layout().total);
      else return;
    } else if (mod && e.key.toLowerCase() === 'd') duplicatePick();
    else if (mod) return;
    else if (by && e.altKey) shift(by, true);
    else if (by && e.shiftKey) longer(by * 0.1);
    else if (by || e.key === 'Home' || e.key === 'End') {
      const all = Array.from(n.parentElement?.querySelectorAll<HTMLElement>('.an-block') ?? []);
      const to = all[e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : Math.max(0, Math.min(all.length - 1, all.indexOf(n) + by))];
      if (to) { choose({ what: n.dataset.kind === 'camera' ? 'camera' : 'clip', id: to.dataset.key ?? '' }); to.focus(); to.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') (e.key === 'ArrowDown' ? moveLane : clipLane).querySelector<HTMLElement>('.an-block[tabindex="0"]')?.focus();
    else if (e.key === 'Delete' || e.key === 'Backspace') { removePick(); refocus(); }
    else if (e.key.toLowerCase() === 's' && !e.altKey) splitPick(headAt());
    else if (e.key === 'Escape') { choose({ what: 'none' }); head.focus({ preventScroll: true }); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  lanes.addEventListener('focusin', (e) => {
    const n = (e.target as Element).closest<HTMLElement>('.an-block');
    if (n && !drag && !n.classList.contains('is-on') && n.matches(':focus-visible')) choose({ what: n.dataset.kind === 'camera' ? 'camera' : 'clip', id: n.dataset.key ?? '' });
  });
  tl.tracks.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); return; }
    if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && lanes.offsetWidth > tl.tracks.clientWidth) { tl.tracks.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });

  onStudio(paint);
  onStage(clock);
  new ResizeObserver(() => { if (tl.tracks.clientWidth !== width) paint(); }).observe(tl.tracks);
  speed.value = String(linkSpeed());
  host.append(tl.node);
  paint();
}
