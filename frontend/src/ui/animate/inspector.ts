import { colourOf, colourTable, onColours } from '../../io/lookup';
import { EASES, type CameraItem, type CameraSource, type Clip } from '../../view/anim-types';
import { AN } from '../anim-strings';
import { docStore } from '../doc-store';
import { el, patchList, q, setAttr, setClass, setDisabled, setHidden, setHtml, setText, setTitle } from '../dom';
import { icon } from '../icons';
import { panelRow, panelSection, segmented, selectField, sliderField, toggleField } from '../panel-parts';
import { drawn } from '../picture-core';
import { S } from '../strings';
import { page, rangeField, textField } from './fields';
import { moveIcon, moveName, scopeName, time, typeIcon } from './names';
import { setLoop } from './player-link';
import { savePreset } from './preset-files';
import { mountTypeForm, type TypeForm } from './type-form';
import { allParts, choose, clipOf, edit, editClip, editMove, freeStart, isMine, layout, moveOf, nameOf, onStudio, ownLength, partsOf, recipeOf, stepCount, STILL, stretch, studio } from './studio';
import { tenth } from './time';

export interface Inspector { form: TypeForm; rename(): void; changeType(type: string): void }

const C = AN.clip;
const M = AN.move;
const G = AN.whole;
const easeOptions = (): Array<{ value: string; label: string }> => EASES.map((e) => ({ value: e, label: AN.eases[e] }));

export function mountInspector(host: HTMLElement, o: { opened(): void }): Inspector {
  const scroll = el('<div class="ui-pp-scroll an-inspect"></div>');
  const whole = wholePage();
  const clip = clipPage((type) => changeType(type));
  const move = movePage();
  const form = mountTypeForm({ closed: () => paint(), opened: o.opened });
  scroll.append(whole.node, clip.node, move.node, form.node);
  host.append(scroll);

  let shownPage: HTMLElement | null = null;
  function paint(): void {
    const p = studio.pick;
    const now = form.isOpen() ? form.node : p.what === 'clip' && clipOf(p.id) ? clip.node : p.what === 'camera' && moveOf(p.id) ? move.node : whole.node;
    if (now === clip.node && p.what === 'clip') clip.paint(clipOf(p.id) as Clip);
    if (now === move.node && p.what === 'camera') move.paint(p.id);
    if (now === whole.node) whole.paint();
    for (const n of [whole.node, clip.node, move.node, form.node]) setHidden(n, n !== now);
    if (shownPage !== now) { shownPage = now; scroll.scrollTop = 0; }
  }
  const changeType = (type: string): void => {
    const copy = type.startsWith('copy:');
    const from = copy ? type.slice(5) : type;
    const plain = studio.normal;
    const r = recipeOf(from) ?? (plain ? { ...plain, from: { ...plain.from, up: 200 }, opacity: 0 } : null);
    if (!r) return;
    const own = !copy && isMine(from);
    form.open({ id: own ? from.slice(7) : null, name: own ? nameOf(from) : '', from, recipe: r, reverse: studio.kinds.find((k) => k.id === from)?.reverse === true });
    paint();
  };
  onStudio((what) => {
    if (what === 'pick' && studio.pick.what !== 'none' && form.isOpen()) form.close();
    paint();
  });
  paint();
  return { form, rename: () => { form.close(); choose({ what: 'none' }); paint(); whole.name(); }, changeType };
}

function heading(p: ReturnType<typeof page>, glyph: string, title: string, note: string, own = true): void {
  setHtml(p.icon, icon(glyph), glyph);
  setText(p.title, title);
  if (own) setAttr(p.title, 'data-no-i18n', '');
  setText(p.note, note);
}

function wholePage(): { node: HTMLElement; paint(): void; name(): void } {
  const p = page();
  const name = textField(G.name, (v) => edit((a) => { a.name = v; }));
  const total = sliderField({ label: G.total, min: 2, max: 60, step: 0.5, typeMin: 0.5, typeMax: 1200, value: 10, unit: 's', onChange: stretch });
  const end = sliderField({ label: G.end, min: 0, max: 10, step: 0.1, typeMax: 60, value: 0.8, unit: 's', onChange: (v) => edit((a) => { a.endHold = v; }) });
  const loop = toggleField({ label: S.play.loop, value: false, onChange: (on) => { edit((a) => { a.loop = on; }); setLoop(on); } });
  const preset = el<HTMLButtonElement>(`<button class="ui-btn an-wide" type="button">${icon('presetSave')}<span>${G.preset}</span></button>`);
  preset.addEventListener('click', savePreset);
  const body = el('<div class="an-page-body"></div>');
  body.append(panelRow(G.name, name).node, panelRow(G.total, total, { note: G.totalNote }).node, panelRow(G.end, end).node, panelRow(S.play.loop, loop).node, preset, el(`<p class="ui-note">${G.presetNote}</p>`));
  const tip = el(`<p class="an-tip">${icon('info')}<span class="an-tip-text"></span></p>`);
  p.node.append(body, tip);
  return {
    node: p.node,
    name: () => { const f = name.node as HTMLInputElement; f.focus(); f.select(); },
    paint: () => {
      const a = studio.anim;
      heading(p, 'wsAnimate', a?.name ?? G.title, a ? time(layout().total) : '');
      name.set(a?.name ?? '');
      total.set(tenth(layout().total));
      end.set(a?.endHold ?? 0);
      loop.set(a?.loop === true);
      setHidden(body, !a?.clips.length);
      setText(q(tip, '.an-tip-text'), a?.clips.length ? G.tip : AN.start.text);
    },
  };
}

function clipPage(change: (type: string) => void): { node: HTMLElement; paint(c: Clip): void } {
  const p = page();
  let id = '';
  const set = (fn: (c: Clip) => void): void => editClip(id, fn);

  const type = selectField<string>({ label: C.type, options: [], value: '', onChange: (v) => set((c) => { if (v === STILL && c.length === null) c.length = tenth(ownLength(c)); c.type = v; }) });
  const own = el<HTMLButtonElement>(`<button class="ui-btn an-wide" type="button">${icon('customType')}<span></span></button>`);
  own.addEventListener('click', () => { const c = clipOf(id); if (c) change(isMine(c.type) ? c.type : `copy:${c.type}`); });
  const back = toggleField({ label: C.backwards, value: false, onChange: (on) => set((c) => { c.reverse = on; }) });
  const top = el('<div class="an-page-body"></div>');
  const ownRow = el('<div class="an-row-end"></div>');
  ownRow.append(own);
  const backRow = panelRow(C.backwards, back);
  top.append(panelRow(C.type, type).node, ownRow, backRow.node);

  const which = panelSection({ title: C.which, keep: 'animate.which' });
  const scope = segmented<Clip['scope']['what']>({
    label: C.which, value: 'all', options: (['all', 'steps', 'colours', 'parts'] as const).map((v) => ({ value: v, label: C.tabs[v] })),
    onChange: (v) => set((c) => {
      if (v === 'all') c.scope = { what: 'all' };
      if (v === 'steps') c.scope = { what: 'steps', steps: c.scope.steps ?? [1, stepCount()] };
      if (v === 'colours') c.scope = { what: 'colours', colours: used().slice(0, 1).map((u) => u.code) };
      if (v === 'parts') c.scope = { what: 'parts', parts: chosenParts() };
    }),
  });
  const steps = el('<div class="an-scope" data-scope="steps"></div>');
  const says = el('<p class="an-range-says"></p>');
  const pic = el(`<div class="an-steps-pic"><img alt="${C.picture}" hidden></div>`);
  const sayRange = (v: [number, number]): void => setText(says, scopeName({ scope: { what: 'steps', steps: v } } as Clip));
  const range = rangeField({ first: C.first, last: C.last, onInput: (v) => { sayRange(v); picture(v); }, onChange: (v) => set((c) => { c.scope = { what: 'steps', steps: v }; }) });
  steps.append(says, range.node, pic);
  const colours = el('<div class="an-scope" data-scope="colours"></div>');
  const chips = el(`<div class="an-chips" role="group" aria-label="${C.colours}"></div>`);
  colours.append(el(`<p class="ui-note">${C.colours}</p>`), chips);
  chips.addEventListener('click', (e) => {
    const code = Number((e.target as Element).closest<HTMLElement>('.an-chip')?.dataset.key);
    if (Number.isFinite(code)) set((c) => { const held = c.scope.colours ?? []; c.scope = { what: 'colours', colours: held.includes(code) ? held.filter((x) => x !== code) : [...held, code] }; });
  });
  const parts = el('<div class="an-scope" data-scope="parts"></div>');
  const count = el('<p class="an-range-says"></p>');
  const use = el<HTMLButtonElement>(`<button class="ui-btn an-wide" type="button">${icon('select')}<span>${C.use}</span></button>`);
  use.addEventListener('click', () => set((c) => { c.scope = { what: 'parts', parts: chosenParts() }; }));
  parts.append(count, use, el(`<p class="ui-note">${C.useNote}</p>`));
  which.body.append(scope.node, steps, colours, parts);

  const times = panelSection({ title: C.time, keep: 'animate.time' });
  const auto = toggleField({ label: C.auto, value: true, onChange: (on) => set((c) => { c.length = on ? null : tenth(ownLength(c)); }) });
  const length = sliderField({ label: C.length, min: 0.5, max: 30, step: 0.1, typeMin: 0.1, typeMax: 600, value: 4, unit: 's', onChange: (v) => set((c) => { c.length = v; }) });
  const speed = sliderField({ label: C.speed, min: 0.25, max: 4, step: 0.05, value: 1, unit: 'x', first: 1, onChange: (v) => set((c) => { c.speed = v; }) });
  const before = sliderField({ label: C.before, min: 0, max: 10, step: 0.1, typeMax: 60, value: 0, unit: 's', first: 0, onChange: (v) => set((c) => { c.delay = v; }) });
  const after = sliderField({ label: C.after, min: 0, max: 10, step: 0.1, typeMax: 60, value: 0, unit: 's', first: 0, onChange: (v) => set((c) => { c.hold = v; }) });
  const autoRow = panelRow(C.auto, auto);
  times.body.append(autoRow.node, panelRow(C.length, length).node, panelRow(C.speed, speed).node, panelRow(C.before, before).node, panelRow(C.after, after).node);

  const joins = panelSection({ title: C.join, keep: 'animate.join' });
  const how = segmented<Clip['join']['how']>({
    label: C.join, value: 'cut', options: [{ value: 'cut', label: C.joins.cut, icon: 'joinCut' }, { value: 'fade', label: C.joins.fade, icon: 'joinFade' }, { value: 'overlap', label: C.joins.overlap, icon: 'joinOverlap' }],
    onChange: (v) => set((c) => { c.join = { how: v, seconds: v === 'cut' ? 0 : c.join.seconds || 0.5 }; }),
  });
  const joinNote = el('<p class="ui-note"></p>');
  const joinTime = sliderField({ label: C.joinTime, min: 0.1, max: 5, step: 0.1, typeMax: 30, value: 0.5, unit: 's', onChange: (v) => set((c) => { c.join.seconds = v; }) });
  const joinRow = panelRow(C.joinTime, joinTime);
  joins.body.append(how.node, joinNote, joinRow.node);

  p.node.append(top, which.node, times.node, joins.node);

  let asked = '';
  let timer = 0;
  let shownUrl = '';
  const picture = (v: [number, number]): void => {
    const key = `${docStore.state.revision}:${v.join('-')}`;
    if (key === asked) return;
    asked = key;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const ids = partsOf({ scope: { what: 'steps', steps: v } } as Clip);
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent-color').trim();
      void drawn({ width: 640, height: 480, background: 'transparent', ground: false, step: v[1], view: 'iso', manual: { fresh: ids, outline: accent } }).then(trimmed).then((blob) => {
        if (key !== asked || !blob) return;
        const img = q<HTMLImageElement>(pic, 'img');
        const url = URL.createObjectURL(blob);
        img.onload = () => { if (shownUrl) URL.revokeObjectURL(shownUrl); shownUrl = url; };
        img.src = url;
        setHidden(img, false);
      }, () => { asked = ''; });
    }, 160);
  };
  const paintColours = (c: Clip): void => patchList(chips, used(), {
    key: (u) => String(u.code),
    create: () => el<HTMLButtonElement>('<button class="an-chip" type="button"><span></span></button>'),
    update: (n, u) => {
      const found = colourOf(u.code);
      const on = c.scope.colours?.includes(u.code) === true;
      q(n, 'span').style.backgroundColor = found?.value ?? '';
      setTitle(n, `${found?.label ?? u.code} (${u.n})`);
      setAttr(n, 'aria-label', found?.label ?? String(u.code));
      setAttr(n, 'aria-pressed', String(on));
      setClass(n, 'is-on', on);
    },
  });
  void colourTable().catch(() => undefined);
  onColours(() => { const c = clipOf(id); if (c) paintColours(c); });

  return {
    node: p.node,
    paint: (c) => {
      id = c.id;
      heading(p, typeIcon(c.type), nameOf(c.type), `${time(layout().clips.find((s) => s.id === c.id)?.play ?? 0)} · ${scopeName(c)}`);
      type.setOptions([...studio.kinds.map((k) => ({ value: k.id, label: k.name })), ...[...studio.types, ...studio.guests].map((t) => ({ value: `custom:${t.id}`, label: t.name })), { value: STILL, label: nameOf(STILL) }]);
      type.set(c.type);
      setText(q(own, 'span:not(.ui-icon)'), isMine(c.type) ? AN.library.edit : C.own);
      const still = c.type === STILL;
      setHidden(ownRow, still);
      setHidden(backRow.node, still);
      setHidden(which.node, still);
      back.set(c.reverse);
      scope.set(c.scope.what);
      for (const n of [steps, colours, parts]) setHidden(n, n.dataset.scope !== c.scope.what);
      if (c.scope.what === 'steps') {
        const v = c.scope.steps ?? [1, stepCount()];
        range.setMost(stepCount());
        range.set(v);
        sayRange(v);
        if (!still && which.isOpen()) picture(v);
      }
      if (c.scope.what === 'colours') paintColours(c);
      if (c.scope.what === 'parts') setText(count, scopeName(c));
      setDisabled(use, !chosenParts().length);
      setHidden(autoRow.node, still);
      auto.set(c.length === null);
      length.set(tenth(c.length ?? ownLength(c)));
      speed.set(c.speed);
      before.set(c.delay);
      after.set(c.hold);
      setHidden(joins.node, studio.anim?.clips[0]?.id === c.id);
      how.set(c.join.how);
      setText(joinNote, C.joinNotes[c.join.how]);
      setHidden(joinRow.node, c.join.how === 'cut');
      if (c.join.how !== 'cut') joinTime.set(c.join.seconds);
    },
  };
}

/** Cuts away the empty rim round a picture without a background, so that a small model fills its box. */
async function trimmed(blob: Blob): Promise<Blob | null> {
  const image = await createImageBitmap(blob);
  const { width: w, height: h } = image;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ink = canvas.getContext('2d', { willReadFrequently: true });
  if (!ink) return blob;
  ink.drawImage(image, 0, 0);
  const { data } = ink.getImageData(0, 0, w, h);
  let [left, top, right, bottom] = [w, h, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((data[(y * w + x) * 4 + 3] ?? 0) > 8) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
  if (right <= left || bottom <= top) return blob;
  canvas.width = right - left + 13;
  canvas.height = bottom - top + 13;
  ink.drawImage(image, 6 - left, 6 - top);
  return new Promise((resolve) => canvas.toBlob(resolve));
}

function chosenParts(): string[] {
  const held = new Set(docStore.state.selection);
  return allParts().filter((id) => held.has(id));
}
function used(): Array<{ code: number; n: number }> {
  const n = new Map<number, number>();
  for (const id of allParts()) { const c = docStore.placements.get(id)?.colour; if (c !== undefined) n.set(c, (n.get(c) ?? 0) + 1); }
  return [...n].map(([code, count]) => ({ code, n: count })).sort((a, b) => b.n - a.n);
}

function movePage(): { node: HTMLElement; paint(id: string): void } {
  const p = page();
  let id = '';
  const set = (fn: (s: CameraSource) => void): void => editMove(id, (m) => fn(m.source));
  const kind = selectField<CameraSource['kind']>({
    label: M.what, value: 'orbit', options: (['orbit', 'follow', 'view', 'path', 'free'] as const).map((v) => ({ value: v, label: M.kinds[v] })),
    onChange: (v) => {
      const made: CameraSource | null = v === 'orbit' ? { kind: v, turns: 1, height: 25, distance: 1 } : v === 'follow' ? { kind: v, distance: 1.5 } : v === 'free' ? { kind: v } : v === 'view' ? studio.views[0] ? { kind: v, view: studio.views[0].name } : null : studio.paths[0] ? { kind: v, path: studio.paths[0].id } : null;
      if (made) { missing = null; editMove(id, (m) => { m.source = made; }); } else { missing = v; again(); }
    },
  });
  let missing: CameraSource['kind'] | null = null;
  const turns = sliderField({ label: M.turns, min: -3, max: 3, step: 0.05, typeMin: -20, typeMax: 20, value: 1, first: 1, onChange: (v) => set((s) => { if (s.kind === 'orbit') s.turns = v; }) });
  const height = sliderField({ label: M.height, min: -20, max: 85, step: 1, typeMin: -85, value: 25, unit: '°', first: 25, onChange: (v) => set((s) => { if (s.kind === 'orbit') s.height = v; }) });
  const away = sliderField({ label: M.distance, min: 0.3, max: 3, step: 0.05, typeMin: 0.1, typeMax: 10, value: 1, unit: 'x', first: 1, onChange: (v) => set((s) => { if (s.kind === 'orbit' || s.kind === 'follow') s.distance = v; }) });
  const view = selectField<string>({ label: M.view, options: [], value: '', onChange: (v) => set((s) => { if (s.kind === 'view') s.view = v; }) });
  const path = selectField<string>({ label: M.path, options: [], value: '', onChange: (v) => set((s) => { if (s.kind === 'path') s.path = v; }) });
  const back = toggleField({ label: C.backwards, value: false, onChange: (on) => set((s) => { if (s.kind === 'path') s.reverse = on; }) });
  const none = el('<p class="ui-note"></p>');
  const rows = {
    turns: panelRow(M.turns, turns), height: panelRow(M.height, height), away: panelRow(M.distance, away), view: panelRow(M.view, view), path: panelRow(M.path, path), back: panelRow(C.backwards, back),
  };
  const body = el('<div class="an-page-body"></div>');
  body.append(panelRow(M.what, kind).node, none, ...Object.values(rows).map((r) => r.node));
  const times = panelSection({ title: C.time, keep: 'animate.moveTime' });
  const others = (): CameraItem[] => (studio.anim?.camera ?? []).filter((m) => m.id !== id);
  const start = sliderField({ label: M.start, min: 0, max: 30, step: 0.1, typeMax: 3600, value: 0, unit: 's', onChange: (v) => editMove(id, (m) => { m.start = tenth(freeStart(v, m.length, others())); }) });
  const length = sliderField({ label: M.length, min: 0.5, max: 30, step: 0.1, typeMin: 0.3, typeMax: 600, value: 4, unit: 's', onChange: (v) => editMove(id, (m) => {
    const next = Math.min(Infinity, ...(studio.anim?.camera ?? []).filter((x) => x.id !== id && x.start > m.start).map((x) => x.start));
    m.length = tenth(Math.min(v, next - m.start));
  }) });
  const ease = selectField<string>({ label: M.ease, options: easeOptions(), value: 'in-out', onChange: (v) => editMove(id, (m) => { m.ease = v as typeof m.ease; }) });
  const blend = sliderField({ label: M.blend, min: 0, max: 5, step: 0.1, typeMax: 30, value: 0.8, unit: 's', first: 0.8, onChange: (v) => editMove(id, (m) => { m.blend = v; }) });
  times.body.append(panelRow(M.start, start).node, panelRow(M.length, length).node, panelRow(M.ease, ease).node, panelRow(M.blend, blend).node);
  p.node.append(body, times.node);

  const again = (): void => { if (moveOf(id)) paint(id); };
  const paint = (next: string): void => {
    if (next !== id) missing = null;
    id = next;
    const m = moveOf(id);
    if (!m) return;
    const s = m.source;
    const shown = missing ?? s.kind;
    heading(p, moveIcon(s.kind), moveName(m), time(m.length));
    kind.set(shown);
    setText(none, missing === 'view' ? M.noViews : missing === 'path' ? M.noPaths : '');
    setHidden(none, !missing);
    setHidden(rows.turns.node, shown !== 'orbit');
    setHidden(rows.height.node, shown !== 'orbit');
    setHidden(rows.away.node, shown !== 'orbit' && shown !== 'follow');
    setHidden(rows.view.node, shown !== 'view' || !!missing);
    setHidden(rows.path.node, shown !== 'path' || !!missing);
    setHidden(rows.back.node, shown !== 'path' || !!missing);
    if (s.kind === 'orbit') { turns.set(s.turns); height.set(s.height); }
    if (s.kind === 'orbit' || s.kind === 'follow') away.set(s.distance);
    if (s.kind === 'view') { const names = studio.views.map((v) => ({ value: v.name, label: v.name })); view.setOptions(names.some((n) => n.value === s.view) ? names : [...names, { value: s.view, label: M.missing }]); view.set(s.view); }
    if (s.kind === 'path') { const names = studio.paths.map((v) => ({ value: v.id, label: v.name })); path.setOptions(names.some((n) => n.value === s.path) ? names : [...names, { value: s.path, label: M.missing }]); path.set(s.path); back.set(s.reverse === true); }
    start.set(m.start);
    length.set(m.length);
    ease.set(m.ease);
    blend.set(m.blend);
  };
  return { node: p.node, paint };
}
