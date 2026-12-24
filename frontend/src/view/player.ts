import * as THREE from 'three';
import { CameraRig, type CameraPose } from './camera';
import type { ViewName } from './doc-types';
import type { ModelScene } from './model-scene';
import { aimOf } from './named-views';
import { END_HOLD, HOLD_MOST, LENGTH_LEAST, LENGTH_MOST, makePlan, planTime, runLength, START_HOLD, stretched, type PlanMaker, type PlayKind, type PlayPlan, type Timing } from './play';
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
}

/** `hold` is real seconds the last frame stays; `length` the seconds the movement takes at 1 times, null for the plan's own. */
export interface PlayOptions { speed?: number; loop?: boolean; hold?: number; length?: number | null }

/** A kind, or anything that makes a plan from the parts and the look. */
export type PlaySource = PlayKind | PlanMaker;

export const SPEED_MIN = 0.25;
export const SPEED_MAX = 4;
const EMPTY = new THREE.Box3(new THREE.Vector3(-320, -8, -320), new THREE.Vector3(320, 0, 320));

const FLUSH_MS = 120;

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

  constructor(private readonly host: PlayerHost) {}

  status(): PlayStatus {
    const p = this.plan;
    return {
      kind: p?.kind ?? null, playing: this.running, time: this.clock, duration: p ? runLength(p, this.timing) : 0, speed: this.speed, loop: this.loop, hold: this.hold, length: this.length,
      label: p ? p.label(planTime(p, this.timing, this.clock)) : '', recording: this.recording, parts: p?.count ?? 0,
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

  private ready(source: PlaySource, options: PlayOptions): void {
    this.halt(true, true);
    if (options.speed !== undefined) this.speed = this.speedOf(options.speed);
    if (options.loop !== undefined) this.loop = options.loop;
    this.hold = holdOf(options.hold, this.hold);
    if (options.length !== undefined) this.length = lengthOf(options.length);
    this.saved = this.host.rig.pose();
    this.plan = this.planFor(source, this.saved, this.host.rig.camera.aspect, this.length);
    this.clock = 0;
    this.show();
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
    if (this.plan && this.clock > START_HOLD) {
      const moving = this.plan.duration / this.speed;
      const into = this.clock - START_HOLD;
      this.clock = START_HOLD + (into < moving ? (into * this.speed) / next : this.plan.duration / next + into - moving);
    }
    this.speed = next;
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
  framePose(source: PlaySource, fraction: number, view: ViewName | 'current', aspect: number, options: PlayOptions = {}, white = false): CameraPose | null {
    const base = view === 'current' ? this.host.rig.pose() : this.namedPose(view, aspect);
    const plan = this.planFor(source, base, aspect, lengthOf(options.length), white ? new THREE.Color(1, 1, 1) : this.host.ink().background);
    const timing = this.timingOf(options);
    const t = planTime(plan, timing, THREE.MathUtils.clamp(fraction, 0, 1) * runLength(plan, timing));
    this.host.model.setPlay(plan.at(t), plan.reach ?? null);
    return plan.camera(t) ?? (view === 'current' ? null : base);
  }

  afterFrame(): void {
    this.shown = NaN;
    if (this.plan) this.show();
    else this.host.model.setPlay(null);
  }

  record(source: PlaySource, options: PlayOptions & { fps?: number }): Promise<Blob> {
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
    const ink = this.host.ink();
    const box = this.host.fullBox();
    const look = { background, accent: ink.select, pose, box: box.isEmpty() ? EMPTY.clone() : box, aspect };
    const parts = this.host.model.playParts();
    return stretched(typeof source === 'function' ? source(parts, look) : makePlan(source, parts, look), length);
  }

  private namedPose(view: ViewName, aspect: number): CameraPose {
    const rig = new CameraRig();
    rig.size(aspect * 1000, 1000);
    const box = this.host.fullBox();
    const frame = box.isEmpty() ? EMPTY.clone() : box;
    rig.setBounds(frame);
    const aim = aimOf(view);
    rig.look(aim.from, aim.up, frame, false);
    return rig.pose();
  }

  private readonly tick = (now: number): void => {
    this.frame = 0;
    if (!this.running || !this.plan) return;
    const still = START_HOLD + this.plan.duration / this.speed;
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
      this.host.model.setPlay(this.plan.at(t), this.plan.reach ?? null);
      const pose = this.plan.camera(t);
      if (pose) this.host.rig.place(pose, false);
      this.host.redraw();
    } else if (this.recording) this.host.redraw();
  }

  private halt(restore: boolean, quiet = false): void {
    const had = this.plan !== null;
    this.running = false;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    const camera = this.plan ? this.plan.camera(0) !== null : false;
    this.plan = null;
    this.clock = 0;
    this.shown = NaN;
    if (!had) return;
    this.host.model.setPlay(null);
    if (restore && camera && this.saved) this.host.rig.place(this.saved, false);
    this.saved = null;
    this.host.redraw();
    if (!quiet) this.tell();
  }

  private tell(): void {
    const s = this.status();
    for (const fn of this.watchers) fn(s);
  }
}
