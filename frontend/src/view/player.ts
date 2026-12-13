import * as THREE from 'three';
import { CameraRig, type CameraPose } from './camera';
import type { ViewName } from './doc-types';
import type { ModelScene } from './model-scene';
import { aimOf } from './named-views';
import { makePlan, type PlayKind, type PlayPlan } from './play';
import type { SceneInk } from './tokens';

export interface PlayerHost {
  renderer: THREE.WebGLRenderer;
  rig: CameraRig;
  model: ModelScene;
  ink(): SceneInk;
  fullBox(): THREE.Box3;
  redraw(): void;
}

export interface PlayStatus {
  kind: PlayKind | null;
  playing: boolean;
  time: number;
  duration: number;
  speed: number;
  loop: boolean;
  label: string;
  recording: boolean;
  parts: number;
}

export interface PlayOptions { speed?: number; loop?: boolean }

export const SPEED_MIN = 0.25;
export const SPEED_MAX = 4;
const EMPTY = new THREE.Box3(new THREE.Vector3(-320, -8, -320), new THREE.Vector3(320, 0, 320));

export class Player {
  private plan: PlayPlan | null = null;
  private time = 0;
  private speed = 1;
  private loop = false;
  private running = false;
  private frame = 0;
  private last = 0;
  private saved: CameraPose | null = null;
  private recorder: MediaRecorder | null = null;
  private readonly watchers = new Set<(s: PlayStatus) => void>();

  constructor(private readonly host: PlayerHost) {}

  status(): PlayStatus {
    const p = this.plan;
    return { kind: p?.kind ?? null, playing: this.running, time: this.time, duration: p?.duration ?? 0, speed: this.speed, loop: this.loop, label: p ? p.label(this.time) : '', recording: this.recorder !== null, parts: p?.count ?? 0 };
  }

  onChange(fn: (s: PlayStatus) => void): () => void {
    this.watchers.add(fn);
    return () => this.watchers.delete(fn);
  }

  start(kind: PlayKind, options: PlayOptions = {}): PlayStatus {
    this.halt(false);
    if (options.speed !== undefined) this.setSpeed(options.speed);
    if (options.loop !== undefined) this.loop = options.loop;
    this.saved = this.host.rig.pose();
    this.plan = this.planFor(kind, this.saved);
    this.time = 0;
    this.show();
    this.resume();
    return this.status();
  }

  resume(): void {
    if (!this.plan || this.running) return;
    if (this.time >= this.plan.duration) this.time = 0;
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
    this.time = THREE.MathUtils.clamp(fraction, 0, 1) * this.plan.duration;
    this.show();
    this.tell();
  }

  setSpeed(speed: number): void {
    this.speed = THREE.MathUtils.clamp(Number.isFinite(speed) ? speed : 1, SPEED_MIN, SPEED_MAX);
    this.tell();
  }

  setLoop(on: boolean): void {
    this.loop = on;
    this.tell();
  }

  stop(): void {
    this.halt(true);
  }

  info(kind: PlayKind): { duration: number; parts: number } {
    const plan = this.planFor(kind, this.host.rig.pose());
    return { duration: plan.duration, parts: plan.count };
  }

  framePose(kind: PlayKind, fraction: number, view: ViewName | 'current', aspect: number): CameraPose | null {
    const base = view === 'current' ? this.host.rig.pose() : this.namedPose(view, aspect);
    const plan = this.planFor(kind, base);
    const t = THREE.MathUtils.clamp(fraction, 0, 1) * plan.duration;
    this.host.model.setPlay(plan.at(t));
    return plan.camera(t) ?? (view === 'current' ? null : base);
  }

  afterFrame(): void {
    if (this.plan) this.show();
    else this.host.model.setPlay(null);
  }

  record(kind: PlayKind, options: PlayOptions & { fps?: number }): Promise<Blob> {
    const canvas = this.host.renderer.domElement;
    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') return Promise.reject(new Error('This window cannot record video; save the frames as pictures instead.'));
    const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) return Promise.reject(new Error('This window cannot write WebM video; save the frames as pictures instead.'));
    const stream = canvas.captureStream(Math.max(12, Math.min(60, options.fps ?? 30)));
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    return new Promise((resolve, reject) => {
      const off = this.onChange((s) => {
        if (s.playing || this.recorder !== recorder) return;
        off();
        recorder.stop();
      });
      recorder.onstop = () => {
        for (const track of stream.getTracks()) track.stop();
        this.recorder = null;
        this.tell();
        if (chunks.length) resolve(new Blob(chunks, { type: 'video/webm' }));
        else reject(new Error('The recording came out empty.'));
      };
      this.start(kind, { ...options, loop: false });
      this.recorder = recorder;
      recorder.start(250);
      this.tell();
    });
  }

  private planFor(kind: PlayKind, pose: CameraPose): PlayPlan {
    const ink = this.host.ink();
    const box = this.host.fullBox();
    return makePlan(kind, this.host.model.playParts(), { background: ink.background, accent: ink.select, pose, box: box.isEmpty() ? EMPTY.clone() : box });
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
    this.time += (Math.min(now - this.last, 100) / 1000) * this.speed;
    this.last = now;
    if (this.time >= this.plan.duration) {
      if (this.loop && !this.recorder) this.time = 0;
      else {
        this.time = this.plan.duration;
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
    this.host.model.setPlay(this.plan.at(this.time));
    const pose = this.plan.camera(this.time);
    if (pose) this.host.rig.place(pose, false);
    this.host.redraw();
  }

  private halt(restore: boolean): void {
    const had = this.plan !== null;
    this.running = false;
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    const camera = this.plan ? this.plan.camera(0) !== null : false;
    this.plan = null;
    this.time = 0;
    if (!had) return;
    this.host.model.setPlay(null);
    if (restore && camera && this.saved) this.host.rig.place(this.saved, false);
    this.saved = null;
    this.host.redraw();
    this.tell();
  }

  private tell(): void {
    const s = this.status();
    for (const fn of this.watchers) fn(s);
  }
}
