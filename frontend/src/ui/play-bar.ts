import './play-bar.css';
import { api } from '../io/api';
import { askSave, canAsk, savedAt } from '../io/dialog';
import { live } from '../io/live';
import { viewExtras, whenExtras } from '../view/extras';
import { END_HOLD, PLAY_KINDS, type PlayKind } from '../view/play';
import type { PlayOptions, PlayStatus } from '../view/player';
import type { Sequence } from '../view/sequence';
import { videoFile } from '../view/video-type';
import { AN } from './anim-strings';
import { animateKind, animating, showAnimation, togglePlay } from './animate';
import { awake } from './awake';
import { commands, keyLabel, type WindowCommand } from './commands';
import { docStore } from './doc-store';
import { el, q, setDisabled, setHidden, setText, setTitle, store, stored } from './dom';
import { translated } from './i18n';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { writeVideo } from './picture-core';
import { PL } from './play-strings';
import { onShellMounted } from './shell';
import { S, fill } from './strings';
import { onWorkspace } from './workspaces';

const T = S.play;
const KEY = 'formblocks.play';
const SPEEDS = ['0.25', '0.5', '1', '1.5', '2', '3', '4'];
const LENGTHS = ['5', '10', '15', '20', '30', '45', '60', '90', '120'];
const HOLDS = ['0', '0.5', '1', '2', '3', '4', '5'];

interface Kind { id: string; name: string; description: string }
interface Kept { kind: PlayKind; speed: number; loop: boolean; hold: number; length: number | null }

function kept(): Kept {
  let v: Partial<Kept> = {};
  try {
    v = JSON.parse(stored(KEY) ?? '{}') as Partial<Kept>;
  } catch {
    v = {};
  }
  return {
    kind: v.kind && (PLAY_KINDS as readonly string[]).includes(v.kind) ? v.kind : 'rain',
    speed: Number(v.speed) || 1,
    loop: v.loop === true,
    hold: typeof v.hold === 'number' ? v.hold : END_HOLD,
    length: Number(v.length) || null,
  };
}

const nearest = (list: string[], value: number): string => list.reduce((best, v) => (Math.abs(Number(v) - value) < Math.abs(Number(best) - value) ? v : best));

function options(): PlayOptions {
  const e = els();
  return { speed: Number(e.speed.value), loop: e.loop.checked, hold: Number(e.hold.value), length: Number(e.length.value) || null };
}

let bar: HTMLElement | null = null;
let kinds: Kind[] = [];
let opened = false;
let shownPlaying: boolean | null = null;
let scrubbing = false;

export const playOpen = (): boolean => opened;
const openWatchers = new Set<() => void>();
export function onPlayOpen(fn: () => void): void {
  openWatchers.add(fn);
}
function setOpened(on: boolean): void {
  opened = on;
  for (const fn of openWatchers) fn();
}

function els(): { kind: HTMLSelectElement; toggle: HTMLButtonElement; restart: HTMLButtonElement; scrub: HTMLInputElement; time: HTMLElement; speed: HTMLSelectElement; length: HTMLSelectElement; hold: HTMLSelectElement; loop: HTMLInputElement; record: HTMLButtonElement; note: HTMLElement; label: HTMLElement } {
  const b = bar as HTMLElement;
  return {
    kind: q<HTMLSelectElement>(b, '[data-f="kind"]'),
    toggle: q<HTMLButtonElement>(b, '[data-a="toggle"]'),
    restart: q<HTMLButtonElement>(b, '[data-a="restart"]'),
    scrub: q<HTMLInputElement>(b, '[data-f="scrub"]'),
    time: q(b, '.ui-play-time'),
    speed: q<HTMLSelectElement>(b, '[data-f="speed"]'),
    length: q<HTMLSelectElement>(b, '[data-f="length"]'),
    hold: q<HTMLSelectElement>(b, '[data-f="hold"]'),
    loop: q<HTMLInputElement>(b, '[data-f="loop"]'),
    record: q<HTMLButtonElement>(b, '[data-a="record"]'),
    note: q(b, '.ui-play-note'),
    label: q(b, '.ui-play-label'),
  };
}

const CHAIN = 'animation';
let chain: Sequence | null = null;
const chainNow = (): Sequence | null => (chain && els().kind.value === CHAIN ? chain : null);

/** Offers a saved animation among the kinds while the bar is open; null takes it away again. */
function offerChain(next: Sequence | null): void {
  const { kind } = els();
  let option = kind.querySelector<HTMLOptionElement>(`option[value="${CHAIN}"]`);
  chain = next;
  if (!next) {
    if (kind.value === CHAIN) kind.value = kept().kind;
    option?.remove();
    describe();
    return;
  }
  if (!option) {
    option = document.createElement('option');
    option.value = CHAIN;
    kind.append(option);
  }
  setText(option, next.animation.name);
  kind.value = CHAIN;
  describe();
}

function save(): void {
  const e = els();
  store(KEY, JSON.stringify({ kind: chainNow() ? kept().kind : e.kind.value as PlayKind,speed: Number(e.speed.value), loop: e.loop.checked, hold: Number(e.hold.value), length: Number(e.length.value) || null } satisfies Kept));
}

function describe(): void {
  const e = els();
  const words = kinds.find((k) => k.id === e.kind.value)?.description ?? '';
  setText(e.note, words);
  setTitle(e.note, words);
}

function paint(s: PlayStatus): void {
  if (!bar) return;
  const e = els();
  const playing = s.playing;
  if (playing !== shownPlaying) {
    shownPlaying = playing;
    e.toggle.innerHTML = icon(playing ? 'pause' : 'play');
    e.toggle.title = playing ? T.pause : T.play;
    e.toggle.setAttribute('aria-label', e.toggle.title);
    e.toggle.classList.toggle('ui-on', playing);
  }
  if (!scrubbing) e.scrub.value =String(s.duration ? Math.round((s.time / s.duration) * 1000) : 0);
  setText(e.time, fill(T.time, { t: s.time.toFixed(1), d: s.duration.toFixed(1) }));
  setText(e.label, s.recording ? T.recording : s.label);
  e.record.classList.toggle('ui-rec', s.recording);
  setDisabled(e.scrub, s.recording);
  for (const choice of [e.kind, e.speed, e.length, e.hold]) {
    const off = s.recording || (choice === e.length && chainNow() !== null);
    if (choice.disabled !== off) choice.disabled = off;
  }
  setDisabled(e.loop, s.recording);
  setDisabled(e.record, s.recording);
  setDisabled(e.restart, s.recording);
}

function startPlay(kind?: PlayKind, exact: PlayOptions = {}): void {
  const x = viewExtras();
  if (!x || !bar) return;
  const e = els();
  if (kind) { e.kind.value = kind; describe(); }
  save();
  const seq = chainNow();
  const { speed, loop, hold } = { ...options(), ...exact };
  const s = seq ? x.player.startAnimation(seq, { speed, loop, hold }) : x.player.start(e.kind.value as PlayKind, { ...options(), ...exact });
  if (!s.parts) notice(T.empty, 'info');
}

async function loadKinds(): Promise<void> {
  if (kinds.length || !bar) return;
  try {
    kinds = translated(((await api.run('play.kinds', {})).result as { kinds: Kind[] }).kinds);
  } catch {
    kinds = PLAY_KINDS.map((id) => ({ id, name: id, description: '' }));
  }
  const e = els();
  const k = kept();
  for (const kind of kinds) {
    const o = document.createElement('option');
    o.value = kind.id;
    o.textContent = kind.name;
    e.kind.append(o);
  }
  e.kind.value = k.kind;
  e.speed.value = SPEEDS.includes(String(k.speed)) ? String(k.speed) : '1';
  e.loop.checked = k.loop;
  e.length.value = k.length ? nearest(LENGTHS, k.length) : '';
  e.hold.value = nearest(HOLDS, k.hold);
  describe();
}

export async function openPlay(kind?: PlayKind, exact: PlayOptions = {}): Promise<void> {
  if (!bar) return;
  await loadKinds();
  setHidden(bar, false);
  setOpened(true);
  startPlay(kind, exact);
}

export function closePlay(): void {
  if (!bar || !opened) return;
  setOpened(false);
  viewExtras()?.player.stop();
  setHidden(bar, true);
  offerChain(null);
}

async function record(): Promise<void> {
  const x = viewExtras();
  if (!x || !bar) return;
  const e = els();
  save();
  const kind = e.kind.value as PlayKind;
  const seq = chainNow();
  try {
    const { speed, hold } = options();
    const blob = await awake(() => (seq ? x.player.recordAnimation(seq, { speed, hold }) : x.player.record(kind, options())));
    const made = videoFile(blob);
    const name = `build-${seq ? seq.animation.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || CHAIN : kind}.${made.extension}`;
    if (canAsk()) {
      const asked = await askSave(T.record, [{ name: made.name, extensions: [made.extension] }], name);
      if (asked.kind !== 'path') return;
      const path = asked.path.toLowerCase().endsWith(`.${made.extension}`) ? asked.path : `${asked.path}.${made.extension}`;
      await writeVideo(blob, path);
      notice(fill(T.saved, { name: await savedAt(path) }), 'ok');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    notice(fill(T.downloaded, { name }), 'ok');
  } catch (err) {
    noticeError(err);
  }
}

const cmd: WindowCommand = { id: 'view.playBuild', title: T.cmd.title, summary: T.cmd.summary, icon: 'playBuild', group: S.group.view, keys: 'Shift+P', run: () => { if (animating()) togglePlay(); else if (opened) closePlay(); else void openPlay(); } };
commands.add(cmd);

onShellMounted(({ hosts }) => {
  bar = el(`<section class="ui-play-bar" role="region" aria-label="${T.title}" hidden>
<div class="ui-play-row">
  <select class="ui-input ui-play-kind" data-f="kind" aria-label="${T.kind}"></select>
  <button type="button" class="ui-icon-btn" data-a="toggle">${icon('play')}</button>
  <button type="button" class="ui-icon-btn" data-a="restart" title="${T.restart}" aria-label="${T.restart}">${icon('restart')}</button>
  <input type="range" class="ui-play-scrub" data-f="scrub" min="0" max="1000" step="1" value="0" aria-label="${T.scrub}">
  <span class="ui-play-time"></span>
  <button type="button" class="ui-icon-btn" data-a="record" title="${T.record}" aria-label="${T.record}">${icon('record')}</button>
  <button type="button" class="ui-icon-btn" data-a="close" title="${T.close}" aria-label="${T.close}">${icon('close')}</button>
</div>
<div class="ui-play-row ui-play-foot">
  <span class="ui-play-label"></span>
  <span class="ui-play-note"></span>
  <div class="ui-play-set">
    <label class="ui-play-opt"><span>${T.speed}</span><select class="ui-input" data-f="speed">${SPEEDS.map((v) => `<option value="${v}">${v}x</option>`).join('')}</select></label>
    <label class="ui-play-opt" title="${PL.lengthHint}"><span>${PL.length}</span><select class="ui-input" data-f="length"><option value="">${PL.auto}</option>${LENGTHS.map((v) => `<option value="${v}">${fill(PL.seconds, { n: v })}</option>`).join('')}</select></label>
    <label class="ui-play-opt" title="${PL.holdHint}"><span>${PL.hold}</span><select class="ui-input" data-f="hold">${HOLDS.map((v) => `<option value="${v}">${fill(PL.seconds, { n: v })}</option>`).join('')}</select></label>
    <label class="ui-play-opt"><input type="checkbox" data-f="loop"><span>${T.loop}</span></label>
    <button type="button" class="ui-btn ui-play-studio" data-a="studio" title="${AN.cmd.fromPlayHint}">${icon('wsAnimate')}<span>${AN.cmd.fromPlay}</span></button>
  </div>
</div>
</section>`);
  hosts.hud.append(bar);
  const e = els();
  e.kind.addEventListener('change', () => { describe(); startPlay(); });
  e.toggle.addEventListener('click', () => {
    const p = viewExtras()?.player;
    if (!p) return;
    const s = p.status();
    if (!s.kind) startPlay();
    else if (s.playing) p.pause();
    else p.resume();
  });
  e.restart.addEventListener('click', () => startPlay());
  e.scrub.addEventListener('input', () => {
    const wanted = Number(e.scrub.value) / 1000;
    const p = viewExtras()?.player;
    if (!p) return;
    scrubbing = true;
    if (!p.status().kind) startPlay();
    p.pause();
    p.seek(wanted);
  });
  for (const over of ['change', 'pointerup', 'pointercancel', 'blur']) e.scrub.addEventListener(over, () => { scrubbing = false; });
  e.length.addEventListener('change', () => startPlay());
  e.hold.addEventListener('change', () => { save(); viewExtras()?.player.setHold(Number(e.hold.value)); });
  e.speed.addEventListener('change', () => { save(); viewExtras()?.player.setSpeed(Number(e.speed.value)); });
  e.loop.addEventListener('change', () => { save(); viewExtras()?.player.setLoop(e.loop.checked); });
  e.record.addEventListener('click', () => { void record(); });
  q(bar, '[data-a="studio"]').addEventListener('click', () => { const seq = chainNow(); if (seq) showAnimation(seq.animation.id); else void animateKind(e.kind.value as PlayKind, { loop: e.loop.checked, length: Number(e.length.value) || null }); });
  onWorkspace((id) => { if (id === 'animate') closePlay(); });
  q(bar, '[data-a="close"]').addEventListener('click', closePlay);
  bar.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closePlay(); }
  });
  e.toggle.title = `${T.play} · ${keyLabel(cmd.keys)}`;
  whenExtras((x) => x.player.onChange(paint));
  let revision = docStore.state.revision;
  docStore.onChange(() => {
    if (docStore.state.revision === revision) return;
    revision = docStore.state.revision;
    if (opened && !viewExtras()?.player.status().recording) closePlay();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && opened && !ev.defaultPrevented) closePlay();
  });
});

live.on('play', (m) => {
  if (m.action === 'stop') { closePlay(); return; }
  if (m.action !== 'start' || (m.kind === 'animation' && animating())) return;
  const kind = typeof m.kind === 'string' && (PLAY_KINDS as readonly string[]).includes(m.kind) ? m.kind as PlayKind : 'rain';
  void (async () => {
    if (!bar) return;
    await loadKinds();
    const e = els();
    if (typeof m.speed === 'number') e.speed.value = SPEEDS.find((v) => Number(v) >= (m.speed as number)) ?? '1';
    e.loop.checked = m.loop === true;
    const exact: PlayOptions = {};
    if (typeof m.speed === 'number') exact.speed = m.speed;
    if (typeof m.hold === 'number') {
      exact.hold = m.hold;
      e.hold.value = nearest(HOLDS, m.hold);
    }
    if (typeof m.length === 'number' || m.length === null) {
      exact.length = m.length;
      e.length.value = m.length ? nearest(LENGTHS, m.length) : '';
    }
    if (m.sequence && typeof m.sequence === 'object') {
      offerChain(m.sequence as Sequence);
      await openPlay(undefined, exact);
    } else await openPlay(kind, exact);
  })();
});
