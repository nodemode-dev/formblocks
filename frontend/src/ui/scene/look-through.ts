import { cameraLink, whenCameraLink, type CameraPose } from '../../view/camera-link';
import { whenFrameGuide } from '../../view/frame-guide';
import { sceneObjects } from '../../view/scene-objects';
import type { SceneCamera } from '../../view/scene-types';
import { docStore } from '../doc-store';
import { el, q, setHidden, setText } from '../dom';
import { icon } from '../icons';
import { notice } from '../notice';
import { toggleField } from '../panel-parts';
import { runCommand } from '../run';
import { SC } from '../scene-strings';
import { fill } from '../strings';
import { onWorkspace, showSide } from '../workspaces';
import { cameraNamed, onSceneUi, setCamera } from './store';

const T = SC.looking;
const NUDGE_MS = 4000;
const TELL_MS = 300;
const BAR_GAP = 10;

let through: { name: string; before: CameraPose; follow: boolean; sending: number; at: CameraPose; told: CameraPose } | null = null;
const watchers = new Set<() => void>();
let told = 0;
let telling = 0;

export const lookingThrough = (): string | null => through?.name ?? null;

export function onLooking(fn: () => void): void { watchers.add(fn); }

const tell = (): void => { for (const fn of watchers) fn(); };

export const poseOf = (c: SceneCamera): CameraPose => ({ position: c.scene.position, target: c.scene.target, up: c.scene.up, fov: c.fov, orthographic: c.projection === 'orthographic' });

const minus = (a: number[], b: number[]): number[] => a.map((n, i) => n - (b[i] ?? 0));
const dot = (a: number[], b: number[]): number => a.reduce((s, n, i) => s + n * (b[i] ?? 0), 0);
const unit = (a: number[]): number[] => { const l = Math.sqrt(dot(a, a)) || 1; return a.map((n) => n / l); };
const across = (up: number[], along: number[]): number[] => { const k = dot(up, along); return unit(up.map((n, i) => n - k * (along[i] ?? 0))); };

/** The way up of a camera at a place, turned by its roll. */
export function upFor(position: number[], target: number[], roll: number): number[] {
  const f = unit(minus(target, position));
  const y = across(Math.abs(f[1] ?? 0) > 0.9999 ? [0, 0, -1] : [0, 1, 0], f);
  const a = (-roll * Math.PI) / 180;
  const side = [f[1]! * y[2]! - f[2]! * y[1]!, f[2]! * y[0]! - f[0]! * y[2]!, f[0]! * y[1]! - f[1]! * y[0]!];
  return y.map((n, i) => n * Math.cos(a) + (side[i] ?? 0) * Math.sin(a));
}

function near(a: CameraPose, b: CameraPose): boolean {
  const reach = Math.max(1, Math.sqrt(dot(minus(a.position, a.target), minus(a.position, a.target))));
  const close = (p: number[], r: number[], by: number): boolean => Math.sqrt(dot(minus(p, r), minus(p, r))) < by;
  const f = unit(minus(a.target, a.position));
  return a.orthographic === b.orthographic && Math.abs(a.fov - b.fov) < 0.1 && close(a.position, b.position, reach * 0.004) && close(a.target, b.target, reach * 0.004) && close(across(a.up, f), across(b.up, f), 0.004);
}

const nudge = (): void => {
  const now = performance.now();
  bar?.classList.remove('is-nudged');
  requestAnimationFrame(() => bar?.classList.add('is-nudged'));
  if (now - told < NUDGE_MS) return;
  told = now;
  notice(T.held, 'info');
};

function hold(): void {
  sceneObjects()?.hold(through && !through.follow ? nudge : null);
}

function guide(): void {
  const c = through ? cameraNamed(through.name) : null;
  const clear = bar && !bar.hidden ? bar.offsetTop + bar.offsetHeight + BAR_GAP : 0;
  whenFrameGuide((g) => g.set(c ? { aspect: c.aspect, thirds: true, clear } : null));
}

function show(pose: CameraPose, slide: boolean): void {
  if (through) through.at = pose;
  cameraLink()?.place(pose, slide);
}

export function lookThrough(name: string): void {
  const link = cameraLink();
  const c = cameraNamed(name);
  if (!link || !c) return;
  if (through?.name === name) return;
  showSide('');
  through = { name, before: through?.before ?? link.pose(), follow: through?.follow ?? false, sending: 0, at: poseOf(c), told: poseOf(c) };
  show(poseOf(c), true);
  void runCommand('views.goto', { name });
  hold();
  paint();
  guide();
  tell();
}

export function endLook(back = true): void {
  if (!through) return;
  const { before } = through;
  through = null;
  hold();
  guide();
  paint();
  tell();
  if (!back) return;
  cameraLink()?.place(before, true);
  void runCommand('camera.set', { position: before.position, focus: before.target, up: before.up, fov: before.fov, projection: before.orthographic ? 'orthographic' : 'perspective', axes: 'scene' });
}

/** Shows a change of the camera being looked through before it is sent. */
export function previewCamera(name: string, change: Partial<CameraPose>): void {
  const c = cameraNamed(name);
  if (c && through?.name === name) show({ ...poseOf(c), ...change }, false);
}

let bar: HTMLElement | null = null;
const follow = toggleField({
  label: T.follow,
  value: false,
  onChange: (on) => {
    if (through) through.follow = on;
    hold();
  },
});

export function mountLookBar(host: HTMLElement): void {
  bar = el(`<div class="ui-look" role="status" hidden><span class="ui-look-icon">${icon('lookThrough')}</span><span class="ui-look-text"></span><label class="ui-look-follow"><span></span></label><button class="ui-btn ui-btn-primary ui-look-done" type="button"></button></div>`);
  const label = q(bar, '.ui-look-follow');
  setText(q(label, 'span'), T.follow);
  label.append(follow.node);
  const done = q<HTMLButtonElement>(bar, '.ui-look-done');
  setText(done, T.done);
  done.addEventListener('click', () => endLook());
  host.append(bar);
  paint();
}

function paint(): void {
  if (!bar) return;
  if (through) {
    setText(q(bar, '.ui-look-text'), fill(T.text, { name: through.name }));
    follow.set(through.follow);
  }
  setHidden(bar, !through);
}

onSceneUi(() => {
  if (!through) return;
  const c = cameraNamed(through.name);
  if (!c) { endLook(); return; }
  guide();
  const pose = poseOf(c);
  if (through.sending) return;
  if (!near(pose, through.at)) show(pose, false);
  if (near(pose, through.told)) return;
  window.clearTimeout(telling);
  telling = window.setTimeout(() => {
    const now = through ? cameraNamed(through.name) : null;
    if (!through || !now || through.sending) return;
    through.told = poseOf(now);
    void runCommand('views.goto', { name: now.name });
  }, TELL_MS);
});

export function renamedLook(from: string, to: string): void {
  if (through?.name !== from) return;
  through.name = to;
  paint();
  tell();
}

let pressed = false;
let after: (() => void) | null = null;
window.addEventListener('pointerdown', () => { pressed = true; }, true);
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, () => {
    pressed = false;
    const run = after;
    after = null;
    if (run) window.setTimeout(run, 0);
  }, true);
}

whenCameraLink((link) => {
  const settled = (p: CameraPose): void => {
    if (!through || near(p, through.at)) return;
    if (pressed) { after = () => settled(link.pose()); return; }
    if (!through.follow) { endLook(false); return; }
    const held = through;
    const c = cameraNamed(held.name);
    held.at = p;
    held.told = p;
    held.sending++;
    const change = { fov: p.fov, projection: p.orthographic ? 'orthographic' : 'perspective' } as const;
    const place = { position: p.position, target: p.target, up: p.up };
    void setCamera(held.name, c ? { ...change, scene: place } : {}, { ...change, position: p.position, focus: p.target, up: p.up, axes: 'scene' }).finally(() => { held.sending--; });
  };
  link.onSettle(settled);
});

onWorkspace((id) => { if (id !== 'scene') endLook(); });

docStore.onChange((c) => {
  const s = docStore.state;
  if (!through || !c.before || (c.before.path === s.path && c.before.tab === s.tab)) return;
  const { fov, orthographic } = through.before;
  endLook(false);
  const link = cameraLink();
  if (link) link.place({ ...link.pose(), fov, orthographic }, false);
});
