import './play-bar.css';
import { api } from '../io/api';
import { askSave, inDesktop } from '../io/dialog';
import { live } from '../io/live';
import { baseName } from '../io/recent';
import { viewExtras, whenExtras } from '../view/extras';
import { PLAY_KINDS, type PlayKind } from '../view/play';
import type { PlayStatus } from '../view/player';
import { commands, keyLabel, type WindowCommand } from './commands';
import { docStore } from './doc-store';
import { el, q, setDisabled, setHidden, setText, store, stored } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { writeVideo } from './picture-core';
import { onShellMounted } from './shell';
import { S, fill } from './strings';

const T = S.play;
const KEY = 'formblocks.play';
const SPEEDS = ['0.25', '0.5', '1', '1.5', '2', '3', '4'];

interface Kind { id: string; name: string; description: string }
interface Kept { kind: PlayKind; speed: number; loop: boolean }

function kept(): Kept {
  try {
    const v = JSON.parse(stored(KEY) ?? '{}') as Partial<Kept>;
    return { kind: v.kind && (PLAY_KINDS as readonly string[]).includes(v.kind) ? v.kind : 'rain', speed: Number(v.speed) || 1, loop: v.loop === true };
  } catch {
    return { kind: 'rain', speed: 1, loop: false };
  }
}

let bar: HTMLElement | null = null;
let kinds: Kind[] = [];
let opened = false;
let shownPlaying: boolean | null = null;

export const playOpen = (): boolean => opened;
const openWatchers = new Set<() => void>();
export function onPlayOpen(fn: () => void): void {
  openWatchers.add(fn);
}
function setOpened(on: boolean): void {
  opened = on;
  for (const fn of openWatchers) fn();
}

function els(): { kind: HTMLSelectElement; toggle: HTMLButtonElement; restart: HTMLButtonElement; scrub: HTMLInputElement; time: HTMLElement; speed: HTMLSelectElement; loop: HTMLInputElement; record: HTMLButtonElement; note: HTMLElement; label: HTMLElement } {
  const b = bar as HTMLElement;
  return {
    kind: q<HTMLSelectElement>(b, '[data-f="kind"]'),
    toggle: q<HTMLButtonElement>(b, '[data-a="toggle"]'),
    restart: q<HTMLButtonElement>(b, '[data-a="restart"]'),
    scrub: q<HTMLInputElement>(b, '[data-f="scrub"]'),
    time: q(b, '.ui-play-time'),
    speed: q<HTMLSelectElement>(b, '[data-f="speed"]'),
    loop: q<HTMLInputElement>(b, '[data-f="loop"]'),
    record: q<HTMLButtonElement>(b, '[data-a="record"]'),
    note: q(b, '.ui-play-note'),
    label: q(b, '.ui-play-label'),
  };
}

function save(): void {
  const e = els();
  store(KEY, JSON.stringify({ kind: e.kind.value as PlayKind, speed: Number(e.speed.value), loop: e.loop.checked } satisfies Kept));
}

function describe(): void {
  const e = els();
  setText(e.note, kinds.find((k) => k.id === e.kind.value)?.description ?? '');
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
  if (document.activeElement !== e.scrub) e.scrub.value = String(s.duration ? Math.round((s.time / s.duration) * 1000) : 0);
  setText(e.time, fill(T.time, { t: s.time.toFixed(1), d: s.duration.toFixed(1) }));
  setText(e.label, s.recording ? T.recording : s.label);
  e.record.classList.toggle('ui-rec', s.recording);
  setDisabled(e.scrub, s.recording);
  e.kind.disabled = s.recording;
  setDisabled(e.restart, s.recording);
}

function startPlay(kind?: PlayKind): void {
  const x = viewExtras();
  if (!x || !bar) return;
  const e = els();
  if (kind) { e.kind.value = kind; describe(); }
  save();
  const s = x.player.start(e.kind.value as PlayKind, { speed: Number(e.speed.value), loop: e.loop.checked });
  if (!s.parts) notice(T.empty, 'info');
}

async function loadKinds(): Promise<void> {
  if (kinds.length || !bar) return;
  try {
    kinds = ((await api.run('play.kinds', {})).result as { kinds: Kind[] }).kinds;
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
  describe();
}

export async function openPlay(kind?: PlayKind): Promise<void> {
  if (!bar) return;
  await loadKinds();
  setHidden(bar, false);
  setOpened(true);
  startPlay(kind);
}

export function closePlay(): void {
  if (!bar || !opened) return;
  setOpened(false);
  viewExtras()?.player.stop();
  setHidden(bar, true);
}

async function record(): Promise<void> {
  const x = viewExtras();
  if (!x || !bar) return;
  const e = els();
  save();
  const kind = e.kind.value as PlayKind;
  try {
    const blob = await x.player.record(kind, { speed: Number(e.speed.value) });
    const name = `build-${kind}.webm`;
    if (inDesktop()) {
      const asked = await askSave(T.record, [{ name: 'WebM', extensions: ['webm'] }], name);
      if (asked.kind !== 'path') return;
      const path = /\.webm$/i.test(asked.path) ? asked.path : `${asked.path}.webm`;
      const done = await writeVideo(blob, path);
      notice(fill(T.saved, { name: baseName(done.written) }), 'ok');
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

const cmd: WindowCommand = { id: 'view.playBuild', title: T.cmd.title, summary: T.cmd.summary, icon: 'playBuild', group: S.group.view, keys: 'Shift+P', run: () => { if (opened) closePlay(); else void openPlay(); } };
commands.add(cmd);

onShellMounted(({ hosts }) => {
  bar = el(`<section class="ui-play-bar" role="region" aria-label="${T.title}" hidden>
<div class="ui-play-row">
  <select class="ui-input ui-play-kind" data-f="kind" aria-label="${T.kind}"></select>
  <button type="button" class="ui-icon-btn" data-a="toggle">${icon('play')}</button>
  <button type="button" class="ui-icon-btn" data-a="restart" title="${T.restart}" aria-label="${T.restart}">${icon('restart')}</button>
  <input type="range" class="ui-play-scrub" data-f="scrub" min="0" max="1000" step="1" value="0" aria-label="${T.scrub}">
  <span class="ui-play-time"></span>
  <select class="ui-input ui-play-speed" data-f="speed" aria-label="${T.speed}">${SPEEDS.map((v) => `<option value="${v}">${v}x</option>`).join('')}</select>
  <label class="ui-play-loop"><input type="checkbox" data-f="loop"><span>${T.loop}</span></label>
  <button type="button" class="ui-icon-btn" data-a="record" title="${T.record}" aria-label="${T.record}">${icon('record')}</button>
  <button type="button" class="ui-icon-btn" data-a="close" title="${T.close}" aria-label="${T.close}">${icon('close')}</button>
</div>
<div class="ui-play-row ui-play-foot"><span class="ui-play-note"></span><span class="ui-play-label"></span></div>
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
    const p = viewExtras()?.player;
    if (!p) return;
    if (!p.status().kind) startPlay();
    p.pause();
    p.seek(Number(e.scrub.value) / 1000);
  });
  e.speed.addEventListener('change', () => { save(); viewExtras()?.player.setSpeed(Number(e.speed.value)); });
  e.loop.addEventListener('change', () => { save(); viewExtras()?.player.setLoop(e.loop.checked); });
  e.record.addEventListener('click', () => { void record(); });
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
  if (m.action !== 'start') return;
  const kind = typeof m.kind === 'string' && (PLAY_KINDS as readonly string[]).includes(m.kind) ? m.kind as PlayKind : 'rain';
  void (async () => {
    if (!bar) return;
    await loadKinds();
    const e = els();
    if (typeof m.speed === 'number') e.speed.value = SPEEDS.find((v) => Number(v) >= (m.speed as number)) ?? '1';
    e.loop.checked = m.loop === true;
    await openPlay(kind);
    if (typeof m.speed === 'number') viewExtras()?.player.setSpeed(m.speed);
  })();
});
