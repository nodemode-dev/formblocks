import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { PointerRay } from './doc-types';
import { viewExtras } from './extras';
import { unitsAt, type SceneTool, type ToolHost } from './scene-tool';
import type { SceneInk } from './tokens';
import { byFinger, reach, touchFeel } from './touch-hub';

export type FlexPart = 'at' | 'ahead' | 'back';
export interface FlexHandle { at: number[]; ahead?: number[]; back?: number[] }
export interface FlexDrawing { line: number[][]; handles: FlexHandle[]; wheels: boolean; closed: boolean }

/** What the hands do to a flexible part in the 3D view, told to whoever holds it. */
export interface FlexHands {
  pick(index: number): void;
  /** While something is dragged; `ray` is the pointer's own when it was let go, and `to` is null when the drag was given up. */
  drag(index: number, part: FlexPart, to: number[] | null, done: boolean, ray?: PointerRay): void;
  insert(after: number, at: number[]): void;
}

const MARK_PX = 13;
const DISC_PX = 20;
const KNOB_PX = 13;
const LINE_REACH = 9;
const SHEET = 64;

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const ray = new THREE.Ray();
const viewport = new THREE.Vector4();

type Face = 'plain' | 'on' | 'knob' | 'plus';
interface Held { index: number; part: FlexPart; from: THREE.Vector3; plane: THREE.Plane; grip: THREE.Vector3; now: number[]; x: number; y: number; moved: boolean }

const css = (c: THREE.Color): string => `#${c.getHexString()}`;

/** The points, handles and middle line of the flexible part that is chosen. They are drawn over the model and are no part of it. */
export class FlexEditor implements SceneTool {
  readonly overlay = new THREE.Scene();
  private readonly solid = new LineMaterial({ linewidth: 2.5, worldUnits: false, transparent: true, depthTest: false, depthWrite: false });
  private readonly thin = new LineMaterial({ linewidth: 1.5, worldUnits: false, transparent: true, depthTest: false, depthWrite: false });
  private readonly line: Line2;
  private readonly arms: LineSegments2;
  private readonly discs: THREE.Sprite[] = [];
  private readonly knobs: THREE.Sprite[];
  private readonly plus: THREE.Sprite;
  private readonly sheets = new Map<Face, THREE.SpriteMaterial>();
  private hands: FlexHands | null = null;
  private spec: FlexDrawing | null = null;
  private chosen = -1;
  private held: Held | null = null;
  private onMark = false;
  private colours: SceneInk;

  constructor(private readonly h: ToolHost) {
    this.colours = h.ink();
    const first = new LineGeometry();
    first.setPositions([0, 0, 0, 0, 0, 0]);
    this.line = new Line2(first, this.solid);
    const empty = new LineSegmentsGeometry();
    empty.setPositions([0, 0, 0, 0, 0, 0]);
    this.arms = new LineSegments2(empty, this.thin);
    for (const [node, material] of [[this.line, this.solid], [this.arms, this.thin]] as const) {
      node.frustumCulled = false;
      node.onBeforeRender = (renderer: THREE.WebGLRenderer) => { renderer.getViewport(viewport); material.resolution.set(viewport.z, viewport.w); };
      this.overlay.add(node);
    }
    this.line.renderOrder = 1;
    this.arms.renderOrder = 2;
    this.knobs = [this.sprite('knob', 5), this.sprite('knob', 5)];
    this.plus = this.sprite('plus', 6);
    this.plus.visible = false;
    this.ink(this.colours);
  }

  bind(hands: FlexHands): void { this.hands = hands; }

  set(spec: FlexDrawing | null, chosen: number): void {
    const had = this.spec !== null;
    this.spec = spec;
    this.chosen = spec && chosen < spec.handles.length ? chosen : -1;
    this.build();
    if (!spec) this.h.canvas.classList.remove('is-on-mark');
    if (had !== (spec !== null)) this.h.touched();
  }

  get dragging(): boolean { return this.held !== null; }

  shown(): boolean {
    if (!this.spec) return false;
    const s = viewExtras()?.player.status();
    return !s?.recording && !s?.playing;
  }

  leads(): boolean { return false; }

  reach(box: THREE.Box3): void {
    for (const p of this.spec?.handles ?? []) for (const v of [p.at, p.ahead, p.back]) if (v) box.expandByPoint(a.fromArray(v));
  }

  fit(camera: THREE.PerspectiveCamera, _width: number, height: number): void {
    const scale = Math.max(1, touchFeel().handleScale);
    const size = (s: THREE.Sprite, px: number): void => { s.scale.setScalar(Math.max(1e-6, unitsAt(s.position, camera, height) * scale * px)); };
    for (const d of this.discs) size(d, DISC_PX);
    for (const k of this.knobs) if (k.visible) size(k, KNOB_PX);
    if (this.plus.visible) size(this.plus, DISC_PX);
  }

  hit(x: number, y: number): boolean { return this.markAt(x, y) !== null || this.lineAt(x, y) !== null; }

  hover(x: number, y: number): void {
    const mark = this.markAt(x, y);
    const line = mark || byFinger() ? null : this.lineAt(x, y);
    this.offer(line?.point ?? null);
    const on = mark !== null || line !== null;
    if (on === this.onMark) return;
    this.onMark = on;
    this.h.canvas.classList.toggle('is-on-mark', on);
  }

  leave(): void { if (!byFinger()) this.offer(null); }

  begin(x: number, y: number): boolean {
    const mark = this.markAt(x, y);
    this.offer(null);
    if (!mark) return false;
    if (mark.index !== this.chosen) this.hands?.pick(mark.index);
    const from = this.spot(mark.index, mark.part, new THREE.Vector3());
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.h.rig.forward, from);
    const grip = this.h.rig.ray(x, y, ray).intersectPlane(plane, new THREE.Vector3());
    if (!grip) return false;
    this.held = { ...mark, from, plane, grip, now: from.toArray(), x, y, moved: false };
    return true;
  }

  move(x: number, y: number): void {
    const g = this.held;
    if (!g || !this.h.rig.ray(x, y, ray).intersectPlane(g.plane, b)) return;
    g.now = b.sub(g.grip).add(g.from).toArray();
    g.x = x;
    g.y = y;
    g.moved = true;
    this.hands?.drag(g.index, g.part, g.now, false);
  }

  drop(): void {
    const g = this.held;
    this.held = null;
    if (!g || !g.moved) return;
    this.h.rig.ray(g.x, g.y, ray);
    this.hands?.drag(g.index, g.part, g.now, true, { origin: ray.origin.toArray(), dir: ray.direction.toArray() });
  }

  cancel(): void {
    const g = this.held;
    this.held = null;
    if (g) this.hands?.drag(g.index, g.part, null, true);
  }

  tap(x: number, y: number): void {
    const mark = this.markAt(x, y);
    if (mark) { this.offer(null); this.hands?.pick(mark.index); return; }
    const line = this.lineAt(x, y);
    if (!line) return;
    this.offer(null);
    this.hands?.insert(line.after, line.point.toArray());
  }

  ink(ink: SceneInk): void {
    this.colours = ink;
    this.solid.color.copy(ink.select);
    this.thin.color.copy(ink.ghost);
    const old = [...this.sheets.values()];
    this.sheets.clear();
    this.build();
    for (const k of this.knobs) k.material = this.sheet('knob');
    this.plus.material = this.sheet('plus');
    for (const m of old) { m.map?.dispose(); m.dispose(); }
  }

  dispose(): void {
    for (const m of this.sheets.values()) { m.map?.dispose(); m.dispose(); }
    this.solid.dispose();
    this.thin.dispose();
    this.line.geometry.dispose();
    this.arms.geometry.dispose();
    if (current === this) current = null;
  }

  private build(): void {
    const s = this.spec;
    this.line.visible = (s?.line.length ?? 0) > 1;
    if (s && this.line.visible) {
      const g = new LineGeometry();
      g.setPositions(s.line.flat());
      this.line.geometry.dispose();
      this.line.geometry = g;
    }
    const points = s?.handles ?? [];
    while (this.discs.length > points.length) { const gone = this.discs.pop(); if (gone) this.overlay.remove(gone); }
    points.forEach((p, i) => {
      const disc = this.discs[i] ?? this.sprite('plain', 4);
      this.discs[i] = disc;
      disc.material = this.sheet(i === this.chosen ? 'on' : 'plain');
      disc.position.fromArray(p.at);
    });
    const on = points[this.chosen];
    const ends = [on?.ahead, on?.back].map((v) => (on && v && a.fromArray(v).distanceTo(b.fromArray(on.at)) > 0.01 ? v : null));
    this.knobs.forEach((k, i) => { const v = ends[i]; k.visible = Boolean(v); if (v) k.position.fromArray(v); });
    const pairs = ends.flatMap((v) => (on && v ? [...on.at, ...v] : []));
    this.arms.visible = pairs.length > 0;
    if (pairs.length) {
      const g = new LineSegmentsGeometry();
      g.setPositions(pairs);
      this.arms.geometry.dispose();
      this.arms.geometry = g;
    }
    this.h.invalidate();
  }

  private spot(index: number, part: FlexPart, out: THREE.Vector3): THREE.Vector3 {
    const p = this.spec?.handles[index];
    return p ? out.fromArray(p[part] ?? p.at) : out;
  }

  private offer(point: THREE.Vector3 | null): void {
    if (!point && !this.plus.visible) return;
    this.plus.visible = point !== null;
    if (point) this.plus.position.copy(point);
    this.h.invalidate();
  }

  private screen(p: THREE.Vector3): { x: number; y: number } | null {
    const { width, height } = this.h.size();
    const v = b.copy(p).project(this.h.rig.camera);
    return v.z > 1 || v.z < -1 ? null : { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height };
  }

  private markAt(x: number, y: number): { index: number; part: FlexPart } | null {
    const points = this.spec?.handles ?? [];
    const scale = Math.max(1, touchFeel().handleScale);
    let least = byFinger() ? Math.max(MARK_PX * scale, reach()) : MARK_PX * scale;
    let best: { index: number; part: FlexPart } | null = null;
    const look = (index: number, part: FlexPart, favour: number): void => {
      const s = this.screen(this.spot(index, part, a));
      const d = s ? Math.hypot(s.x - x, s.y - y) - favour : Infinity;
      if (d < least) { least = d; best = { index, part }; }
    };
    this.knobs.forEach((k, i) => { if (k.visible) look(this.chosen, i ? 'back' : 'ahead', 1); });
    points.forEach((_p, i) => look(i, 'at', 0));
    return best;
  }

  /** The place on a curve under the pointer, and the point that comes before it. A loop round wheels takes its wheels from parts instead. */
  private lineAt(x: number, y: number): { after: number; point: THREE.Vector3 } | null {
    const s = this.spec;
    if (!s || s.wheels) return null;
    let least = byFinger() ? reach() : LINE_REACH;
    let found: { at: number; point: THREE.Vector3 } | null = null;
    let from = this.screen(a.fromArray(s.line[0] ?? [0, 0, 0]));
    for (let i = 1; i < s.line.length; i++) {
      const to = this.screen(a.fromArray(s.line[i] ?? [0, 0, 0]));
      if (from && to) {
        const [dx, dy] = [to.x - from.x, to.y - from.y];
        const long = dx * dx + dy * dy;
        const k = long > 0 ? THREE.MathUtils.clamp(((x - from.x) * dx + (y - from.y) * dy) / long, 0, 1) : 0;
        const d = Math.hypot(x - from.x - dx * k, y - from.y - dy * k);
        if (d < least) {
          least = d;
          found = { at: i - 1 + k, point: new THREE.Vector3().fromArray(s.line[i - 1] ?? []).lerp(new THREE.Vector3().fromArray(s.line[i] ?? []), k) };
        }
      }
      from = to;
    }
    if (!found) return null;
    const place = found.at;
    return { after: Math.max(0, this.marksOn(s).filter((n) => n <= place).length - 1), point: found.point };
  }

  private marksOn(s: FlexDrawing): number[] {
    let from = 0;
    return s.handles.map((p) => {
      let [best, far] = [from, Infinity];
      for (let i = from; i < s.line.length; i++) {
        const d = a.fromArray(s.line[i] ?? []).distanceToSquared(b.fromArray(p.at));
        if (d < far - 1e-6) { far = d; best = i; }
      }
      from = best;
      return best;
    });
  }

  private sprite(face: Face, order: number): THREE.Sprite {
    const s = new THREE.Sprite(this.sheet(face));
    s.renderOrder = order;
    this.overlay.add(s);
    return s;
  }

  private sheet(face: Face): THREE.SpriteMaterial {
    const held = this.sheets.get(face);
    if (held) return held;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SHEET;
    const c = canvas.getContext('2d');
    if (c) this.paint(c, face);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const made = new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true, toneMapped: false });
    this.sheets.set(face, made);
    return made;
  }

  private paint(c: CanvasRenderingContext2D, face: Face): void {
    const { select, background, ghost } = this.colours;
    const mid = SHEET / 2;
    const full = face === 'on' || face === 'plus';
    c.lineWidth = 7;
    c.beginPath();
    if (face === 'knob') c.rect(12, 12, SHEET - 24, SHEET - 24);
    else c.arc(mid, mid, mid - 6, 0, Math.PI * 2);
    c.fillStyle = full ? css(select) : css(background);
    c.fill();
    c.strokeStyle = full ? css(background) : face === 'knob' ? css(ghost) : css(select);
    c.stroke();
    if (face !== 'plus') return;
    c.beginPath();
    c.moveTo(mid, 18);
    c.lineTo(mid, SHEET - 18);
    c.moveTo(18, mid);
    c.lineTo(SHEET - 18, mid);
    c.stroke();
  }
}

let current: FlexEditor | null = null;
const waiting = new Set<(e: FlexEditor) => void>();

export const flexEditor = (): FlexEditor | null => current;

export function whenFlexEditor(fn: (e: FlexEditor) => void): void {
  if (current) fn(current);
  else waiting.add(fn);
}

export function attachFlexEdit(host: ToolHost): FlexEditor {
  const made = new FlexEditor(host);
  current = made;
  for (const fn of waiting) fn(made);
  waiting.clear();
  return made;
}
