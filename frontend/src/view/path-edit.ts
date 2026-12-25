import * as THREE from 'three';
import type { PathKey } from './anim-types';
import type { CameraPose } from './camera';
import { viewExtras, whenExtras } from './extras';
import { MoveHandles } from './move-handles';
import type { MoveSession } from './move-hub';
import { HANDLE_PLANES } from './move-hub';
import { makePathCurve, type CurveShape, type PathCurve } from './path-curve';
import { readyPath, simplified, type MadePath, type ReadyPath, type Sample } from './path-make';
import { PathMarks } from './path-marks';
import { CameraWindow } from './path-window';
import { unitsAt, type SceneTool, type ToolHost } from './scene-tool';
import { byFinger, reach, touchFeel } from './touch-hub';

export interface EditPath extends CurveShape { keys: PathKey[] }
export type KeyPart = 'eye' | 'target';

/** What the hands do in the 3D view, told to whoever holds the path. The editor itself keeps nothing but the drawing. */
export interface PathHands {
  pick(index: number | null, part: KeyPart): void;
  /** While a point or its target is dragged; `done` once at the end, and with null when the drag was given up. */
  drag(index: number, part: KeyPart, to: number[] | null, done: boolean): void;
  insert(segment: number, share: number): void;
  time(seconds: number, flying: boolean): void;
  /** The person moved the view by hand while looking through the path. */
  lookEnded(): void;
}

const MARK_PX = 13;
const ARROW_PX = 62;
const LINE_REACH = 8;
const RECORD_MS = 33;
const RECORD_MOST = 60000;

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const ray = new THREE.Ray();

interface Held { index: number; part: KeyPart; from: THREE.Vector3; plane: THREE.Plane; grip: THREE.Vector3; now: number[] }

const same = (p: CameraPose, q: CameraPose): boolean => {
  const scale = Math.max(1, Math.hypot(...p.position.map((v, i) => v - (p.target[i] ?? 0)))) * 1e-4;
  return p.position.every((v, i) => Math.abs(v - (q.position[i] ?? 0)) < scale) && p.target.every((v, i) => Math.abs(v - (q.target[i] ?? 0)) < scale) && Math.abs(p.fov - q.fov) < 1e-3;
};

export class PathEditor implements SceneTool {
  readonly overlay = new THREE.Scene();
  private readonly marks: PathMarks;
  private readonly handles: MoveHandles;
  private readonly window: CameraWindow;
  private hands: PathHands | null = null;
  private path: EditPath | null = null;
  private curve: PathCurve | null = null;
  private points: number[] = [];
  private chosen = -1;
  private part: KeyPart = 'eye';
  private seconds = 0;
  private held: Held | null = null;
  private onMark = false;
  private looking = false;
  private kept: CameraPose | null = null;
  private placed: CameraPose | null = null;
  private flying = 0;
  private last = 0;
  private whilePlaying = false;
  private recording: { samples: Sample[]; timer: number; began: number; done: (made: MadePath | null) => void; tick: (seconds: number) => void } | null = null;

  constructor(private readonly h: ToolHost) {
    this.marks = new PathMarks(h.ink());
    this.window = new CameraWindow(h);
    this.handles = new MoveHandles({ scene: this.overlay, canvas: h.canvas, rig: h.rig, model: h.model, ink: h.ink(), size: h.size, invalidate: h.invalidate, own: { port: () => ({ begin: (handle) => this.session(handle) }) } });
    this.overlay.add(this.marks.group);
    whenExtras((x) => x.player.onChange(() => this.playChanged()));
  }

  bind(hands: PathHands): void { this.hands = hands; }

  /** Draws this path, or nothing; a drag under way goes on. */
  set(path: EditPath | null, chosen: number, part: KeyPart): void {
    const had = this.path !== null;
    this.path = path;
    this.chosen = path && chosen < path.keys.length ? chosen : -1;
    this.part = part;
    this.build();
    if (!path) {
      this.fly(false);
      this.look(false);
      if (this.kept) {
        const { fov, orthographic } = this.kept;
        this.h.rig.place({ ...this.h.rig.pose(), fov, orthographic }, false);
      }
      this.kept = null;
      this.h.canvas.classList.remove('is-on-mark');
    }
    if (had !== (path !== null)) this.h.touched();
  }

  get length(): number { return this.curve?.seconds ?? 0; }
  get times(): number[] { return this.curve?.times ?? []; }

  setTime(seconds: number): void {
    this.seconds = seconds;
    this.travel();
  }

  /** Lets the small camera fly its way from where it is; at the end it stops, on a closed path it goes round again. */
  fly(on: boolean): void {
    if (on === (this.flying !== 0)) return;
    if (!on) {
      cancelAnimationFrame(this.flying);
      this.flying = 0;
      this.hands?.time(this.seconds, false);
      return;
    }
    if (!this.curve) return;
    if (this.seconds >= this.curve.seconds - 0.01) this.seconds = 0;
    this.last = performance.now();
    this.flying = requestAnimationFrame(this.step);
    this.hands?.time(this.seconds, true);
  }

  get flies(): boolean { return this.flying !== 0; }

  /** Puts the view itself on the path; false puts it back where it was. */
  look(on: boolean): void {
    if (on === this.looking) return;
    this.looking = on && this.curve !== null;
    if (this.looking) {
      this.kept ??= this.h.rig.pose();
      this.travel();
    } else if (this.kept) {
      this.h.rig.place(this.kept, false);
      this.kept = null;
    }
    this.h.invalidate();
  }

  showWhilePlaying(on: boolean): void {
    this.whilePlaying = on;
    this.h.invalidate();
  }

  /** Steps the view back until the whole path and the model can be seen. */
  overview(): void {
    if (!this.path) return;
    this.look(false);
    const box = this.h.box().clone();
    this.reach(box);
    box.expandByScalar(box.getSize(a).length() * 0.05);
    this.h.rig.frame(box, null, true);
  }

  preview(frame: HTMLElement | null): void { this.window.into(frame); }

  pose(): CameraPose { return this.h.rig.pose(); }

  middle(ids?: string[]): number[] | null {
    const box = ids ? this.h.model.visibleBox(new Set(ids)) : this.h.box();
    return box.isEmpty() ? null : box.getCenter(new THREE.Vector3()).toArray();
  }

  ready(kind: ReadyPath): MadePath {
    const { width, height } = this.h.size();
    return readyPath(kind, this.h.box(), this.h.rig.pose(), width / Math.max(1, height));
  }

  place(segment: number, share: number): PathKey | null { return this.curve?.place(segment, share) ?? null; }

  /** The point of the way at a moment, as one that can be put between two others. */
  split(seconds: number): { segment: number; share: number } | null {
    const c = this.curve;
    if (!c) return null;
    const segment = Math.max(0, c.times.filter((t) => t <= seconds).length - 1);
    const from = c.times[segment] ?? 0;
    const to = c.times[segment + 1] ?? c.seconds;
    return to > from ? { segment, share: THREE.MathUtils.clamp((seconds - from) / (to - from), 0.02, 0.98) } : null;
  }

  /** Follows the view until `stopRecording`, then answers the move as a path of few points; null when the view stood still. */
  record(tick: (seconds: number) => void): Promise<MadePath | null> {
    this.stopRecording();
    return new Promise((done) => {
      const began = performance.now();
      const take = (): void => {
        const r = this.recording;
        if (!r) return;
        const ms = performance.now() - began;
        const p = this.h.rig.pose();
        r.samples.push({ at: ms / 1000, position: p.position, target: p.target, fov: p.fov });
        tick(ms / 1000);
        if (ms > RECORD_MOST) this.stopRecording();
      };
      this.recording = { samples: [], timer: window.setInterval(take, RECORD_MS), began, done, tick };
      take();
      this.h.invalidate();
    });
  }

  stopRecording(): void {
    const r = this.recording;
    if (!r) return;
    window.clearInterval(r.timer);
    this.recording = null;
    r.done(simplified(r.samples));
    this.h.invalidate();
  }

  shown(): boolean {
    if (!this.path || this.looking || this.recording) return false;
    const s = viewExtras()?.player.status();
    return !s?.recording && (!s?.playing || this.whilePlaying);
  }

  leads(): boolean { return this.path !== null || this.recording !== null; }

  reach(box: THREE.Box3): void {
    for (const k of this.path?.keys ?? []) box.expandByPoint(a.fromArray(k.position)).expandByPoint(a.fromArray(k.target));
  }

  before(): void {
    if (!this.looking || !this.placed || same(this.h.rig.pose(), this.placed)) return;
    this.looking = false;
    this.placed = null;
    this.fly(false);
    this.hands?.lookEnded();
  }

  fit(camera: THREE.PerspectiveCamera, _width: number, height: number, live: boolean): void {
    const scale = Math.max(1, touchFeel().handleScale);
    this.marks.fit(camera, height, scale);
    const key = this.path?.keys[this.chosen];
    this.handles.group.visible = live && key !== undefined;
    if (!live || !key) return;
    const unit = unitsAt(a.fromArray(this.part === 'eye' ? key.position : key.target), camera, height);
    if (unit > 0) this.handles.stretch(unit * ARROW_PX * scale);
    this.handles.group.visible = unit > 0;
  }

  after(): void {
    this.handles.group.visible = this.path?.keys[this.chosen] !== undefined;
    const s = viewExtras()?.player.status();
    if (this.shown() && !s?.playing) this.window.draw();
  }

  hit(x: number, y: number): boolean {
    return this.markAt(x, y) !== null || this.handles.nearest(x, y) !== null || this.lineAt(x, y) !== null;
  }

  hover(x: number, y: number): void {
    const mark = this.markAt(x, y);
    const arrow = mark ? null : this.handles.nearest(x, y);
    this.handles.hover(arrow?.index ?? null);
    const line = mark || arrow || byFinger() ? null : this.lineAt(x, y);
    if (!byFinger()) this.offer(line);
    const on = mark !== null || line !== null;
    if (on !== this.onMark) {
      this.onMark = on;
      this.h.canvas.classList.toggle('is-on-mark', on);
    }
  }

  leave(): void {
    if (!byFinger()) this.offer(null);
  }

  begin(x: number, y: number): boolean {
    const mark = this.markAt(x, y);
    this.offer(null);
    const arrow = mark ? null : this.handles.nearest(x, y);
    if (arrow) return this.handles.begin(arrow.index, x, y);
    if (!mark) return false;
    if (mark.index !== this.chosen || mark.part !== this.part) this.hands?.pick(mark.index, mark.part);
    const from = this.spot(mark.index, mark.part, new THREE.Vector3());
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.h.rig.forward, from);
    const grip = this.h.rig.ray(x, y, ray).intersectPlane(plane, new THREE.Vector3());
    if (!grip) return false;
    this.held = { ...mark, from, plane, grip, now: from.toArray() };
    return true;
  }

  move(x: number, y: number): void {
    if (this.handles.held) { this.handles.move(x, y); return; }
    const g = this.held;
    if (!g || !this.h.rig.ray(x, y, ray).intersectPlane(g.plane, b)) return;
    g.now = b.sub(g.grip).add(g.from).toArray();
    this.hands?.drag(g.index, g.part, g.now, false);
  }

  drop(): void {
    if (this.handles.held) { this.handles.drop(); return; }
    const g = this.held;
    this.held = null;
    if (g) this.hands?.drag(g.index, g.part, g.now, true);
  }

  cancel(): void {
    if (this.handles.held) { this.handles.cancel(); return; }
    const g = this.held;
    this.held = null;
    if (g) this.hands?.drag(g.index, g.part, null, true);
  }

  tap(x: number, y: number): void {
    const mark = this.markAt(x, y);
    if (mark) { this.offer(null); this.hands?.pick(mark.index, mark.part); return; }
    const line = this.lineAt(x, y);
    if (!line) return;
    if (byFinger() && !this.near(this.marks.offered, x, y, reach())) { this.offer(line); return; }
    this.offer(null);
    this.hands?.insert(line.segment, line.share);
  }

  ink(ink: Parameters<MoveHandles['setInk']>[0]): void {
    this.marks.ink(ink);
    this.handles.setInk(ink);
    this.build();
  }

  dispose(): void {
    this.fly(false);
    if (this.recording) window.clearInterval(this.recording.timer);
    this.marks.dispose();
    this.handles.dispose();
    this.window.dispose();
    if (current === this) current = null;
  }

  private readonly step = (now: number): void => {
    this.flying = 0;
    const c = this.curve;
    if (!c) return;
    this.seconds += Math.min(100, now - this.last) / 1000;
    this.last = now;
    const over = this.seconds >= c.seconds;
    if (over) this.seconds = c.closed ? this.seconds % c.seconds : c.seconds;
    this.travel();
    if (!over || c.closed) this.flying = requestAnimationFrame(this.step);
    this.hands?.time(this.seconds, this.flying !== 0);
  };

  private build(): void {
    const p = this.path;
    this.curve = p && p.keys.length > 1 ? makePathCurve(p, p.keys) : null;
    this.points = this.curve?.line() ?? [];
    this.marks.line(this.points);
    this.marks.keys((p?.keys ?? []).map((k) => ({ eye: new THREE.Vector3().fromArray(k.position), aim: new THREE.Vector3().fromArray(k.target) })), this.chosen, this.part);
    const key = p?.keys[this.chosen];
    if (!this.handles.held) this.handles.show(key ? (this.part === 'eye' ? key.position : key.target) : null);
    this.offer(null);
    this.travel();
  }

  private travel(): void {
    const one = this.path?.keys[0];
    const pose = this.curve?.at(this.seconds) ?? (one ? { position: one.position, target: one.target, up: [0, 1, 0], fov: one.fov, orthographic: false } : null);
    this.marks.travel(this.curve && (this.chosen < 0 || this.flying) ? pose : null);
    this.window.look(pose);
    if (this.looking && pose) {
      this.h.rig.place(pose, false);
      this.placed = this.h.rig.pose();
    }
    this.h.invalidate();
  }

  private playChanged(): void {
    if (!this.path) return;
    const s = viewExtras()?.player.status();
    if (s?.playing && this.flying) this.fly(false);
    this.h.invalidate();
  }

  private session(handle: number): MoveSession | null {
    const index = this.chosen;
    const part = this.part;
    const from: number[] = this.spot(index, part, new THREE.Vector3()).toArray();
    const axes = handle < 3 ? [handle] : HANDLE_PLANES[handle - 3];
    if (!this.path?.keys[index] || !axes) return null;
    let now = from;
    return {
      ids: [],
      move: (along) => {
        now = from.slice();
        axes.forEach((axis, i) => { now[axis] = (from[axis] ?? 0) + (along[i] ?? 0); });
        this.hands?.drag(index, part, now, false);
        return along;
      },
      drop: () => {
        this.hands?.drag(index, part, now, true);
        this.handles.show(now);
        return Promise.resolve();
      },
      cancel: () => { this.hands?.drag(index, part, null, true); },
    };
  }

  private spot(index: number, part: KeyPart, out: THREE.Vector3): THREE.Vector3 {
    const key = this.path?.keys[index];
    return key ? out.fromArray(part === 'eye' ? key.position : key.target) : out;
  }

  private offer(at: { point: THREE.Vector3 } | null): void {
    if (!at && !this.marks.offered) return;
    this.marks.offer(at?.point ?? null);
    this.h.invalidate();
  }

  private screen(p: THREE.Vector3): { x: number; y: number } | null {
    const { width, height } = this.h.size();
    const v = b.copy(p).project(this.h.rig.camera);
    return v.z > 1 || v.z < -1 ? null : { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  }

  private near(p: THREE.Vector3 | null, x: number, y: number, within: number): boolean {
    const s = p ? this.screen(p) : null;
    return s !== null && Math.hypot(s.x - x, s.y - y) <= within;
  }

  private markAt(x: number, y: number): { index: number; part: KeyPart } | null {
    const keys = this.path?.keys ?? [];
    const scale = Math.max(1, touchFeel().handleScale);
    let best: { index: number; part: KeyPart } | null = null;
    let least = byFinger() ? Math.max(MARK_PX * scale, reach()) : MARK_PX * scale;
    const look = (index: number, part: KeyPart, favour: number): void => {
      const s = this.screen(this.spot(index, part, a));
      const d = s ? Math.hypot(s.x - x, s.y - y) - favour : Infinity;
      if (d < least) { least = d; best = { index, part }; }
    };
    if (this.chosen >= 0) { look(this.chosen, 'eye', 1); look(this.chosen, 'target', 1); }
    keys.forEach((_k, i) => look(i, 'eye', 0));
    if (best && least > MARK_PX * scale && this.handles.nearest(x, y)) return null;
    return best;
  }

  private lineAt(x: number, y: number): { segment: number; share: number; point: THREE.Vector3 } | null {
    const c = this.curve;
    if (!c) return null;
    const points = this.points;
    const spans = c.times.length - (c.closed ? 0 : 1);
    const each = Math.max(1, Math.round((points.length / 3 - 1) / spans));
    let least = byFinger() ? reach() : LINE_REACH;
    let found: { segment: number; share: number; point: THREE.Vector3 } | null = null;
    let from = this.screen(a.fromArray(points, 0));
    for (let i = 1; i * 3 < points.length; i++) {
      const to = this.screen(a.fromArray(points, i * 3));
      if (from && to) {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const long = dx * dx + dy * dy;
        const k = long > 0 ? THREE.MathUtils.clamp(((x - from.x) * dx + (y - from.y) * dy) / long, 0, 1) : 0;
        const d = Math.hypot(x - from.x - dx * k, y - from.y - dy * k);
        if (d < least) {
          least = d;
          const along = i - 1 + k;
          const segment = Math.min(spans - 1, Math.floor(along / each));
          found = { segment, share: THREE.MathUtils.clamp(along / each - segment, 0.02, 0.98), point: new THREE.Vector3().fromArray(points, (i - 1) * 3).lerp(new THREE.Vector3().fromArray(points, i * 3), k) };
        }
      }
      from = to;
    }
    return found;
  }
}

let current: PathEditor | null = null;
const waiting = new Set<(e: PathEditor) => void>();

export const pathEditor = (): PathEditor | null => current;

export function whenPathEditor(fn: (e: PathEditor) => void): void {
  if (current) fn(current);
  else waiting.add(fn);
}

export function attachPathEdit(host: ToolHost): PathEditor {
  const made = new PathEditor(host);
  current = made;
  for (const fn of waiting) fn(made);
  waiting.clear();
  return made;
}
