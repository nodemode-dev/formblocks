import { addCameraMove } from '../animate';
import { pathEditor } from '../../view/path-edit';
import { READY_PATHS, type ReadyPath } from '../../view/path-make';
import { el, escapeHtml, q, setAttr, setClass, setDisabled, setHidden, setHtml, setText, setTitle } from '../dom';
import { icon } from '../icons';
import { panelList, panelRow, panelSection, segmented, sliderField, toggleField, type PanelRow } from '../panel-parts';
import { CP } from '../path-strings';
import { fill, S } from '../strings';
import { SM } from '../submodel-strings';
import { showSide, sidesAreDrawers } from '../workspaces';
import { addPoint, duplicate, freshPath, insertHere, lengthOf, makeReady, movePoint, onPaths, openPath, paths, pick, record, removePath, removePoint, rename, reverse, seek, setGap, setKeyLook, setLens, setLength, setLook, setLooking, setPath, setPreview, setWhilePlaying, showLens, throughCameras, toggleFly, useView, type KeyLook, type PathChange } from './store';

const READY: Array<{ id: ReadyPath | 'cameras'; icon: string }> = [
  { id: 'ring', icon: 'orbitCamera' },
  { id: 'cameras', icon: 'camera' },
  { id: 'over', icon: 'pathOver' },
  { id: 'low', icon: 'pathLow' },
  { id: 'spiral', icon: 'playSpiral' },
  { id: 'zoom', icon: 'pathZoom' },
];
const secs = (n: number): string => `${n.toFixed(1)} s`;
const tenth = (n: number): number => Math.round(n * 10) / 10;

function button(label: string, glyph: string, run: () => void, o: { title?: string; main?: boolean } = {}): HTMLButtonElement {
  const b = el<HTMLButtonElement>(`<button type="button" class="ui-btn">${icon(glyph)}<span>${escapeHtml(label)}</span></button>`);
  setClass(b, 'ui-btn-primary', o.main === true);
  setTitle(b, o.title ?? label);
  b.addEventListener('click', run);
  return b;
}

/** Where the panel lies over the 3D view, what was asked for there is shown at once. */
const showView = (run: () => void) => (): void => { run(); if (sidesAreDrawers()) showSide(''); };

export function buildPanel(host: HTMLElement): void {
  const root = el('<div class="cp"></div>');

  const top = el(`<div class="cp-top"><p class="ui-note">${CP.hint}</p></div>`);
  const add = button(CP.add.title, 'keyAdd', showView(addPoint), { main: true, title: CP.add.summary });
  const take = button(CP.record.title, 'record', showView(() => { void record(); }), { title: CP.record.summary });
  top.append(add, take);

  const ready = panelSection({ title: CP.ready, keep: 'paths.ready' });
  const grid = el('<div class="cp-ready"></div>');
  grid.append(...READY.map(({ id, icon: glyph }) => {
    const b = el<HTMLButtonElement>(`<button type="button" class="cp-card" title="${escapeHtml(CP.madeHint[id])}">${icon(glyph)}<span>${CP.made[id]}</span></button>`);
    b.addEventListener('click', showView(() => { if (id === 'cameras') void throughCameras(); else if (READY_PATHS.includes(id)) makeReady(id); }));
    return b;
  }));
  ready.body.append(grid);

  const all = panelSection({ title: CP.list, keep: 'paths.list', actions: [{ label: CP.fresh, icon: 'add', run: freshPath }] });
  const list = panelList({ label: CP.list, onSelect: openPath, onRename: rename, onRemove: (id) => { void removePath(id); } });
  all.body.append(list.node);

  const own = panelSection({
    title: CP.free.replace('{n}', '').trim(), keep: 'paths.own',
    actions: [
      { label: SM.renameButton, icon: 'rename', run: () => { if (paths.open?.id) { all.setOpen(true); list.rename(paths.open.id); } } },
      { label: S.edit.duplicate.title, icon: 'duplicate', run: duplicate },
      { label: CP.reverse, icon: 'reverse', run: () => { void reverse(); } },
      { label: S.edit.del.title, icon: 'delete', run: () => { void removePath(); } },
    ],
  });
  const flight = el(`<div class="cp-flight"><button type="button" class="ui-icon-btn" data-a="fly"></button><input class="ui-pp-range" type="range" min="0" max="1000" step="1" value="0" aria-label="${CP.time}"><span class="cp-flight-time"></span></div>`);
  const fly = q<HTMLButtonElement>(flight, '[data-a="fly"]');
  const scrub = q<HTMLInputElement>(flight, 'input');
  const clock = q(flight, '.cp-flight-time');
  fly.addEventListener('click', showView(toggleFly));
  scrub.addEventListener('input', () => seek((Number(scrub.value) / 1000) * paths.length));
  const look = button(CP.look.title, 'lookThrough', showView(() => setLooking(!paths.looking)), { title: CP.look.summary });
  const use = button(CP.use, 'wsAnimate', () => { const p = paths.open; if (p?.id) addCameraMove({ kind: 'path', path: p.id }, tenth(lengthOf(p))); });
  const acts = el('<div class="cp-acts"></div>');
  acts.append(look, use);
  const length = sliderField({ label: CP.length, min: 1, max: 30, step: 0.1, typeMin: 0.5, typeMax: 600, value: 8, unit: 's', onChange: setLength });
  const line = segmented({ label: CP.line, options: [{ value: 'smooth', label: CP.smooth }, { value: 'straight', label: CP.straight }], value: 'smooth', onChange: (v) => setPath({ smooth: v === 'smooth' }) });
  const pace = segmented({ label: CP.pace, options: [{ value: 'steady', label: CP.steady, title: CP.steadyHint }, { value: 'timed', label: CP.timed, title: CP.timedHint }], value: 'steady', onChange: (v) => setPath({ steady: v === 'steady' }) });
  const aim = segmented({ label: CP.aim, options: [{ value: 'model', label: CP.model, title: CP.modelHint }, { value: 'own', label: CP.own, title: CP.ownHint }], value: 'own', onChange: setLook });
  const closed = toggleField({ label: CP.closed, value: false, onChange: (on) => setPath({ closed: on }) });
  const sees = toggleField({ label: CP.window, value: paths.preview, onChange: setPreview });
  const playing = toggleField({ label: CP.playing, value: false, onChange: setWhilePlaying });
  const wide = (row: PanelRow): HTMLElement => { row.node.classList.add('cp-wide'); return row.node; };
  own.body.append(flight, acts, panelRow(CP.length, length).node, panelRow(CP.line, line).node, panelRow(CP.pace, pace).node, panelRow(CP.aim, aim).node, wide(panelRow(CP.closed, closed)), wide(panelRow(CP.window, sees)), wide(panelRow(CP.playing, playing)));

  const points = panelSection({ title: CP.points, keep: 'paths.points', actions: [{ label: CP.insert, icon: 'keyAdd', run: insertHere }] });
  const note = el(`<p class="ui-note">${CP.pointsHint}</p>`);
  const rows = panelList({
    label: CP.points,
    onSelect: (id) => pick(Number(id)),
    onMove: (id, to) => movePoint(Number(id), to),
    onRemove: (id) => removePoint(Number(id)),
    actions: [{ id: 'delete', label: S.edit.del.title, icon: 'delete', run: (id) => removePoint(Number(id)) }],
  });
  const one = el('<div class="cp-point" role="group"></div>');
  const view = button(CP.fromView, 'view', useView, { title: CP.fromViewHint });
  const at = segmented<KeyLook>({
    label: CP.aim,
    options: [{ value: 'model', label: CP.model, title: CP.modelHint }, { value: 'part', label: CP.part, title: CP.partHint }, { value: 'own', label: CP.own, title: CP.ownHint }],
    value: 'own',
    onChange: (v) => { if (!setKeyLook(v)) at.set(paths.key?.look ?? paths.open?.look ?? 'own'); },
  });
  const lens = sliderField({ label: CP.lens, min: 10, max: 100, value: 40, unit: '°', first: 40, onInput: showLens, onChange: setLens });
  const gap = sliderField({ label: CP.gap, min: 0.1, max: 10, step: 0.1, typeMin: 0, typeMax: 600, value: 2, unit: 's', onChange: setGap });
  const lensRow = panelRow(CP.lens, lens);
  setTitle(lensRow.node, CP.lensHint);
  const gapRow = panelRow(CP.gap, gap);
  rows.node.classList.add('cp-rows');
  one.append(view, panelRow(CP.aim, at, { stack: true }).node, lensRow.node, gapRow.node);
  points.body.append(note, rows.node, one);

  root.append(top, ready.node, all.node, own.node, points.node);
  host.append(root);

  const paint = (what: PathChange): void => {
    const p = paths.open;
    const flies = (p?.keys.length ?? 0) > 1;
    if (what === 'list' || what === 'path') {
      const shown = paths.list.map((w) => (w.id === p?.id ? p : w));
      setHidden(all.node, shown.length === 0);
      list.set(shown.map((w) => ({ id: w.id, label: w.name, icon: 'cameraPath', meta: secs(lengthOf(w)) })), p?.id ?? null);
      setHidden(own.node, !flies);
      setHidden(points.node, !p);
    }
    if (what === 'path' && p) {
      setText(q(own.node, '.ui-sec-name'), p.name);
      const total = tenth(lengthOf(p));
      if (flies) length.set(total);
      line.set(p.smooth ? 'smooth' : 'straight');
      pace.set(p.steady ? 'steady' : 'timed');
      aim.set(p.look);
      closed.set(p.closed);
      closed.setDisabled(p.keys.length < 3);
      setDisabled(use, !p.id);
    }
    if (what === 'path' || what === 'pick') {
      const key = paths.key;
      const n = paths.index;
      const times = pathEditor()?.times ?? [];
      rows.set((p?.keys ?? []).map((k, i) => ({ id: String(i), label: fill(CP.point, { n: i + 1 }), icon: 'keyframe', meta: secs(times[i] ?? k.at) })), n >= 0 ? String(n) : null);
      if (what === 'pick' && n >= 0) rows.select(String(n));
      setHidden(one, !key);
      if (key && p) {
        setAttr(one, 'aria-label', fill(CP.point, { n: n + 1 }));
        at.set(key.look ?? p.look);
        lens.set(key.fov);
        gap.set(tenth(n ? key.at - (p.keys[n - 1]?.at ?? 0) : 0));
        setHidden(gapRow.node, n === 0 || p.steady);
      }
    }
    if (what === 'state') {
      const glyph = paths.flying ? 'pause' : 'play';
      setHtml(fly, icon(glyph), glyph);
      setTitle(fly, paths.flying ? CP.pause : CP.preview);
      setAttr(fly, 'aria-label', fly.title);
      setClass(look, 'is-on', paths.looking);
      setAttr(look, 'aria-pressed', String(paths.looking));
      setClass(take, 'is-on', paths.recording);
      setText(q(take, 'span:not(.ui-icon)'), paths.recording ? CP.stop : CP.record.title);
      setDisabled(add, paths.recording);
      sees.set(paths.preview);
      playing.set(paths.whilePlaying);
    }
    if (what === 'time' || what === 'path') {
      const share = paths.length ? paths.seconds / paths.length : 0;
      if (Number(scrub.value) !== Math.round(share * 1000)) scrub.value = String(Math.round(share * 1000));
      scrub.style.setProperty('--ui-pp-at', `${(share * 100).toFixed(1)}%`);
      setText(clock, `${paths.seconds.toFixed(1)} / ${secs(paths.length)}`);
    }
  };
  onPaths(paint);
  for (const what of ['list', 'path', 'pick', 'state', 'time'] as const) paint(what);
}
