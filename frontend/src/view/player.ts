import * as THREE from 'three';
import { CameraRig, type CameraPose } from './camera';
import type { ViewName } from './doc-types';
import type { ModelScene } from './model-scene';
import { aimOf } from './named-views';
import type { Recipe } from './anim-types';
import { clockAt, END_HOLD, HOLD_MOST, LENGTH_LEAST, LENGTH_MOST, makePlan, planTime, runLength, startHold, stretched, type PlanMaker, type PlayingClip, type PlayKind, type PlayLook, type PlayPlan, type Timing } from './play';
import { StandIn, type PlayStage } from './play-stand';
import type { PlayPart } from './model-scene';
import { makeSequence, PlanStore, PREVIEW_HOLD, previewMaker, sameParts, type ClipTime, type Sequence } from './sequence';
import type { SceneInk } from './tokens';

export interface PlayerHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  rig: CameraRig;
  model: ModelScene;
  ink(): SceneInk;
  fullBox(): THREE.Box3;
  redraw(): void;
}

export interface PlayStatus {
  kind: string | null;
  playing: boolean;
  /** Real seconds since the run began and of the whole run, the holds at both ends included. */
  time: number;
  duration: number;
  speed: number;
  loop: boolean;
  hold: number;
  length: number | null;
  label: string;
  recording: boolean;
  parts: number;
  /** The plan's own seconds whatever the speed; the end hold counts on in real seconds. */
  at: number;
  clip: PlayingClip | null;
  /** The saved animation's name. */
  name: string;
}

/** `hold` is real seconds the last frame stays; `length` the seconds the movement takes at 1 times, null for the plan's own. */
export interface PlayOptions { speed?: number; loop?: boolean; hold?: number; length?: number | null }

/** A kind, or anything that makes a plan from the parts and the look. */
export type PlaySource = PlayKind | PlanMaker;

/** `hold` and `loop` left out are the animation's own; `at` is where to begin, in the animation's seconds. */
export interface AnimationOptions { speed?: number; loop?: boolean; hold?: number; at?: number; paused?: boolean }
export interface AnimationInfo { duration: number; run: number; parts: number; clips: ClipTime[] }

const POSE_SAME = 0.01;
const samePose = (a: CameraPose, b: CameraPose): boolean => a.orthographic === b.orthographic && Math.abs(a.fov - b.fov) < POSE_SAME
  && (['position', 'target', 'up'] as const).every((k) => a[k].every((n, i) => Math.abs(n - (b[k][i] ?? 0)) < POSE_SAME));

export const SPEED_MIN = 0.25;
export const SPEED_MAX = 4;
const EMPTY = new THREE.Box3(new THREE.Vector3(-320, -8, -320), new THREE.Vector3(320, 0, 320));

const FLUSH_MS = 120;
/** Room round the stand-in for parts that come from outside. */
const STAND_ROOM = 70;

const holdOf = (v: number | undefined, or: number): number => (v !== undefined && Number.isFinite(v) ? THREE.MathUtils.clamp(v, 0, HOLD_MOST) : or);
const lengthOf = (v: number | null | undefined): number | null => (v ? THREE.MathUtils.clamp(v, LENGTH_LEAST, LENGTH_MOST) : null);
const nextFrame = (): Promise<void> => new Promise((resolve) => { requestAnimationFrame(() => resolve()); });

export class Player {
  private plan: PlayPlan | null = null;
  private clock = 0;
  private shown = NaN;
  private speed = 1;
  private hold = END_HOLD;
  private length: number | null = null;
  private loop = false;
  private running = false;
  private frame = 0;
  private last = 0;
  private saved: CameraPose | null = null;
  private recorder: MediaRecorder | null = null;
  private recording = false;
  private unseen = 0;
  private readonly watchers = new Set<(s: PlayStatus) => void>();
  private source: PlaySource | null = null;
  private sequence: Sequence | null = null;
  private store = new PlanStore();
  private storedLook = '';
  /** The plan has the camera at the moment shown. */
  private driving = false;
  private stand: StandIn | null = null;
  /** Where the camera was before it went to the stand-in. */
  private left: CameraPose | null = null;
  private drawn: { key: string; parts: PlayPart[]; plan: PlayPlan } | null = null;

  constructor(private readonly host: PlayerHost) {}

  private get stage(): PlayStage {
    return this.stand ?? this.host.model;
  }

  status(): PlayStatus {
    const p = this.plan;
    const t = p ? planTime(p, this.timing, this.clock) : 0;
    return {
      at: p ? t + Math.max(0, this.clock - startHold(p) - p.duration / this.speed) : 0, clip: p?.clip?.(t) ?? null, name: this.sequence?.animation.name ?? '',
      kind: p?.kind ?? null, playing: this.running, time: this.clock, duration: p ? runLength(p, this.timing) : 0, speed: this.speed, loop: this.loop, hold: this.hold, length: this.length,
      label: p ? p.label(t) : '', recording: this.recording, parts: p?.count ?? 0,
    };
  }

  private get timing(): Timing {
    return { speed: this.speed, hold: this.hold };
  }

  onChange(fn: (s: PlayStatus) => void): () => void {
    this.watchers.add(fn);
    return () => this.watchers.delete(fn);
  }

  start(source: PlaySource, options: PlayOptions = {}): PlayStatus {
    this.ready(source, options);
    this.resume();
    return this.status();
  }

  startAnimation(seq: Sequence, options: AnimationOptions = {}): PlayStatus {
    this.ready(seq, { speed: options.speed, loop: options.loop ?? seq.animation.loop, hold: options.hold ?? seq.animation.endHold, length: null }, options.at ?? 0);
    if (options.paused) this.tell();
    else this.resume();
    return this.status();
  }

  /** Takes an edited animation while it plays or waits, at the time it is, with the camera it began with. */
  updateAnimation(seq: Sequence): boolean {
    const before = this.sequence;
    if (!before || !this.plan || !this.saved || this.recording) return false;
    const { at } = this.status();
    if (seq.animation.endHold !== before.animation.endHold) this.hold = holdOf(seq.animation.endHold, this.hold);
    if (seq.animation.loop !== before.animation.loop) this.loop = seq.animation.loop;
    this.sequence = seq;
    this.plan = this.sequencePlan(seq, this.saved);
    this.clock = clockAt(this.plan, this.timing, Math.min(at, this.plan.duration + this.hold));
    this.shown = NaN;
    this.show();
    this.tell();
    return true;
  }

  recordAnimation(seq: Sequence, options: { speed?: number; hold?: number; fps?: number } = {}): Promise<Blob> {
    return this.record(seq, { ...options, hold: options.hold ?? seq.animation.endHold, length: null });
  }

  /** `duration` is the animation without its end hold, `clips` where each clip lies in it. */
  infoAnimation(seq: Sequence): AnimationInfo {
    const plan = makeSequence(seq.animation, this.host.model.playParts(), this.lookFrom(this.host.rig.pose(), this.host.rig.camera.aspect), seq);
    return { duration: plan.duration, run: runLength(plan, { speed: 1, hold: holdOf(seq.animation.endHold, END_HOLD) }), parts: plan.count, clips: plan.clips };
  }

  /** Shows an animation type again and again on the open model, or on a few boxes when there is none. A change goes on where the last one was. */
  previewType(recipe: Recipe, options: { reverse?: boolean; speed?: number } = {}): PlayStatus {
    const empty = !this.host.model.playParts().length;
    const before = this.plan?.kind === 'preview' && empty === (this.stand !== null) ? this.status() : null;
    this.halt(!before, true, before !== null);
    if (empty && !this.stand) {
      this.stand = new StandIn();
      this.host.scene.add(this.stand.root);
      this.left = this.host.rig.pose();
      this.host.rig.place(this.namedPose('iso', this.host.rig.camera.aspect, STAND_ROOM), false);
    }
    this.ready(previewMaker(recipe, options.reverse ?? false), { speed: options.speed ?? 1, loop: true, hold: PREVIEW_HOLD, length: null }, 0, true);
    if (before?.duration) this.seek(before.time / before.duration);
    this.resume();
    return this.status();
  }

  /** Goes to a moment in the plan's own seconds; past its end the seconds are those of the end hold. */
  seekTo(seconds: number): void {
    if (!this.plan) return;
    this.clock = clockAt(this.plan, this.timing, THREE.MathUtils.clamp(seconds, 0, this.plan.duration + this.hold));
    this.show();
    this.tell();
  }

  private ready(source: PlaySource | Sequence, options: PlayOptions, at = 0, kept = false): void {
    if (!kept) this.halt(true, true);
    if (options.speed !== undefined) this.speed = this.speedOf(options.speed);
    if (options.loop !== undefined) this.loop = options.loop;
    this.hold = holdOf(options.hold, this.hold);
    if (options.length !== undefined) this.length = lengthOf(options.length);
    this.saved ??= this.host.rig.pose();
    if (typeof source === 'object') this.sequence = source;
    else this.source = source;
    this.plan = this.planNow(this.saved);
    this.clock = at > 0 ? clockAt(this.plan, this.timing, Math.min(at, this.plan.duration + this.hold)) : 0;
    this.show();
  }

  private planNow(pose: CameraPose): PlayPlan {
    if (this.sequence) return this.sequencePlan(this.sequence, pose);
    return this.planFor(this.source ?? 'rain', pose, this.host.rig.camera.aspect, this.length);
  }

  private sequencePlan(seq: Sequence, pose: CameraPose): PlayPlan {
    const look = this.lookFrom(pose, this.host.rig.camera.aspect);
    const now = JSON.stringify(look);
    const fresh = now !== this.storedLook;
    this.storedLook = now;
    return makeSequence(seq.animation, this.host.model.playParts(), look, seq, this.store, fresh);
  }

  resume(): void {
    if (!this.plan || this.running) return;
    if (this.clock >= runLength(this.plan, this.timing)) this.clock = 0;
    this.running = true;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
    this.tell();
  }

  pause(): void {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.tell();
  }

  seek(fraction: number): void {
    if (!this.plan) return;
    this.clock = THREE.MathUtils.clamp(fraction, 0, 1) * runLength(this.plan, this.timing);
    this.show();
    this.tell();
  }

  private speedOf(speed: number): number {
    return THREE.MathUtils.clamp(Number.isFinite(speed) ? speed : 1, SPEED_MIN, SPEED_MAX);
  }

  setSpeed(speed: number): void {
    const next = this.speedOf(speed);
    const { at } = this.status();
    this.speed = next;
    if (this.plan && this.clock > startHold(this.plan)) this.clock = clockAt(this.plan, this.timing, at);
    this.tell();
  }

  /** Real seconds the last frame stays, whatever the speed. */
  setHold(seconds: number): void {
    this.hold = holdOf(seconds, this.hold);
    this.tell();
  }

  setLoop(on: boolean): void {
    this.loop = on;
    this.tell();
  }

  stop(): void {
    this.halt(true);
  }

  /** `duration` is the movement at 1 times, `run` the real seconds of the whole run with both holds. */
  info(source: PlaySource, options: PlayOptions = {}): { duration: number; run: number; parts: number } {
    const plan = this.planFor(source, this.host.rig.pose(), this.host.rig.camera.aspect, lengthOf(options.length));
    return { duration: plan.duration, run: runLength(plan, this.timingOf(options)), parts: plan.count };
  }

  private timingOf(options: PlayOptions): Timing {
    return { speed: this.speedOf(options.speed ?? 1), hold: holdOf(options.hold, END_HOLD) };
  }

  /** Poses the model for one moment, `fraction` of the whole run, and answers the camera for it. */
  framePose(source: PlaySource, fraction: number, view: ViewName | 'current' | CameraPose, aspect: number, options: PlayOptions & { key?: string } = {}, white = false): CameraPose | null {
    const base = typeof view === 'object' ? view : view === 'current' ? this.host.rig.pose() : this.namedPose(view, aspect);
    const background = white ? new THREE.Color(1, 1, 1) : this.host.ink().background;
    const name = typeof source === 'string' ? source : options.key;
    const key = name ? JSON.stringify([name, options.length ?? null, this.lookFrom(base, aspect, background)]) : '';
    const parts = this.host.model.playParts();
    const plan = key && this.drawn?.key === key && sameParts(parts, this.drawn.parts) ? this.drawn.plan : this.planFor(source, base, aspect, lengthOf(options.length), background);
    this.drawn = key ? { key, parts, plan } : null;
    const timing = this.timingOf(options);
    const t = planTime(plan, timing, THREE.MathUtils.clamp(fraction, 0, 1) * runLength(plan, timing));
    this.host.model.setPlay(plan.at(t), plan.reach ?? null);
    return plan.camera(t) ?? (view === 'current' ? null : base);
  }

  afterFrame(): void {
    this.shown = NaN;
    if (this.plan && !this.stand) this.show();
    else this.host.model.setPlay(null);
  }

  record(source: PlaySource | Sequence,options: PlayOptions & { fps?: number }): Promise<Blob> {
    const canvas = this.host.renderer.domElement;
    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') return Promise.reject(new Error('This window cannot record video; save the frames as pictures instead.'));
    const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) return Promise.reject(new Error('This window cannot write WebM video; save the frames as pictures instead.'));
    if (this.recording) return Promise.reject(new Error('A recording is already being made.'));
    const loop = this.loop;
    this.ready(source, { ...options, loop: false });
    this.recording = true;
    this.tell();
    return this.captured(canvas, type, options.fps ?? 30).finally(() => {
      this.recording = false;
      this.recorder = null;
      this.loop = loop;
      this.tell();
    });
  }

  private async captured(canvas: HTMLCanvasElement, type: string, fps: number): Promise<Blob> {
    await nextFrame();
    await nextFrame();
    if (!this.plan) throw new Error('The recording was stopped before it began.');
    const stream = canvas.captureStream(THREE.MathUtils.clamp(fps, 12, 60));
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
    this.recorder = recorder;
    recorder.start(250);
    const ended = new Promise<void>((resolve) => {
      const off = this.onChange((s) => {
        if (s.playing) return;
        off();
        resolve();
      });
    });
    this.resume();
    await ended;
    if (recorder.state !== 'inactive') {
      this.host.redraw();
      await nextFrame();
      await nextFrame();
      await new Promise((resolve) => { window.setTimeout(resolve, FLUSH_MS); });
    }
    if (recorder.state !== 'inactive') recorder.stop();
    await stopped;
    for (const track of stream.getTracks()) track.stop();
    if (!chunks.length) throw new Error('The recording came out empty.');
    return new Blob(chunks, { type: 'video/webm' });
  }

  private backdrop(): THREE.Color {
    const b = this.host.scene.background;
    if (b instanceof THREE.Color) return b;
    const image: unknown = b instanceof THREE.Texture ? b.image : null;
    const px = image instanceof HTMLCanvasElement ? image.getContext('2d')?.getImageData(image.width >> 1, image.height >> 1, 1, 1).data : null;
    if (!px) return this.host.ink().background;
    return new THREE.Color().setRGB((px[0] ?? 0) / 255, (px[1] ?? 0) / 255, (px[2] ?? 0) / 255, THREE.SRGBColorSpace);
  }

  private planFor(source: PlaySource, pose: CameraPose, aspect: number, length: number | null, background = this.backdrop()): PlayPlan {
    const look = this.lookFrom(pose, aspect, background);
    const parts = this.stage.playParts();
    return typeof source === 'function' ? stretched(source(parts, look), length) : makePlan(source, parts, look, length);
  }

  private lookFrom(pose: CameraPose, aspect: number, background = this.backdrop()): PlayLook {
    return { background, accent: this.host.ink().select, pose, box: this.boxNow(), aspect };
  }

  private boxNow(): THREE.Box3 {
    if (this.stand) return this.stand.box.clone();
    const box = this.host.fullBox();
    return box.isEmpty() ? EMPTY.clone() : box;
  }

  private namedPose(view: ViewName, aspect: number, room = 0): CameraPose {
    const rig = new CameraRig();
    rig.size(aspect * 1000, 1000);
    const frame = this.boxNow().expandByScalar(room);
    rig.setBounds(frame);
    const aim = aimOf(view);
    rig.look(aim.from, aim.up, frame, false);
    return rig.pose();
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    if (!this.running || !this.plan) return;
    const still = startHold(this.plan) + this.plan.duration / this.speed;
    const total = still + this.hold;
    const gone = (now - this.last) / 1000;
    this.last = now;
    if (this.clock < still) {
      this.clock = Math.min(still, this.clock + Math.min(gone, 0.1));
      this.unseen = this.clock === still && this.recording ? 2 : 0;
    } else if (this.unseen > 0) this.unseen--;
    else this.clock += Math.min(gone, 1);
    if (this.clock >= total) {
      if (this.loop && !this.recording) this.clock = 0;
      else {
        this.clock = total;
        this.show();
        this.running = false;
        this.tell();
        return;
      }
    }
    this.show();
    this.tell();
    this.frame = requestAnimationFrame(this.tick);
  };

  private show(): void {
    if (!this.plan) return;
    const t = planTime(this.plan, this.timing, this.clock);
    if (t !== this.shown) {
      this.shown = t;
      let pose = this.plan.camera(t);
      if (pose && !this.driving && this.sequence && this.saved) {
        const now = this.host.rig.pose();
        if (!samePose(now, this.saved)) {
          this.saved = now;
          this.plan = this.sequencePlan(this.sequence, now);
          pose = this.plan.camera(t);
        }
      }
      this.stage.setPlay(this.plan.at(t), this.plan.reach ?? null);
      if (pose) this.host.rig.place(pose, false);
      else if (this.driving && this.saved) this.host.rig.place(this.saved, false);
      this.driving = pose !== null;
      this.host.redraw();
    } else if (this.recording) this.host.redraw();
  }

  /** Ends what plays. `keep` leaves the camera, its first place and the stand-in for what comes next. */
  private halt(restore: boolean, quiet = false, keep = false): void {
    const had = this.plan !== null;
    this.running = false;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    this.plan = null;
    this.source = null;
    this.sequence = null;
    this.clock = 0;
    this.shown = NaN;
    if (!had || keep) return;
    this.host.model.setPlay(null);
    this.stand?.dispose();
    this.stand = null;
    const back = this.left ?? (this.driving ? this.saved : null);
    if (restore && back) this.host.rig.place(back, false);
    this.left = null;
    this.driving = false;
    this.saved = null;
    this.host.redraw();
    if (!quiet) this.tell();
  }

  private tell(): void {
    const s = this.status();
    for (const fn of this.watchers) fn(s);
  }
}
