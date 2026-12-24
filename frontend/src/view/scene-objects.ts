import '../styles/scene-marks.css';
import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { CameraRig } from './camera';
import type { ModelScene } from './model-scene';
import { handleAxes, type MoveSession } from './move-hub';
import { MoveHandles } from './move-handles';
import type { LightKind, SceneThing } from './scene-types';
import type { SceneInk } from './tokens';
import { byFinger } from './touch-hub';

export interface ScenePlace { position: number[]; target: number[] }

export interface SceneMark extends ScenePlace {
  thing: SceneThing;
  kind: LightKind | 'camera';
  glyph: string;
  label: string;
  colour: string;
  enabled: boolean;
  angle: number;
  range: number;
  up: number[];
  aspect: number | null;
  orthographic: boolean;
}

export interface SceneMarksLook {
  shown: boolean;
  marks: SceneMark[];
  chosen: SceneThing | null;
  /** The camera the view looks through: it has no mark, the eye is inside it. */
  through: string | null;
}

export interface ScenePort {
  words: { aim: string };
  choose(thing: SceneThing | null): void;
  open(thing: SceneThing): void;
  preview(thing: SceneThing, place: ScenePlace | null): void;
  commit(thing: SceneThing, place: Partial<ScenePlace>): void;
  remove(thing: SceneThing): void;
}

export interface SceneObjectsHost {
  scene: THREE.Scene;
  canvas: HTMLElement;
  rig: CameraRig;
  model: ModelScene;
  ink: SceneInk;
  size(): { width: number; height: number };
  surfaceAt(x: number, y: number): THREE.Vector3 | null;
  invalidate(): void;
}

const EDGE_PX = 30;
const SLOP = 4;
const ARROWS_PX = 78;
const LEAST = 1;
const WIRE_PX: Record<SceneMark['kind'], [number, number, number]> = { camera: [30, 20, 34], spot: [15, 15, 40], sun: [16, 16, 46], point: [0, 0, 0] };

const sameThing = (a: SceneThing | null, b: SceneThing | null): boolean => a === b || (!!a && !!b && a.what === b.what && a.name === b.name);
const keyOf = (t: SceneThing): string => `${t.what}:${t.name}`;

function circle(radius: number, z: number, steps: number, plane: 'z' | 'x' | 'y' = 'z'): number[] {
  const out: number[] = [];
  const at = (i: number): number[] => {
    const a = (i / steps) * Math.PI * 2;
    const c = Math.cos(a) * radius;
    const s = Math.sin(a) * radius;
    return plane === 'z' ? [c, s, z] : plane === 'x' ? [z, c, s] : [c, z, s];
  };
  for (let i = 0; i < steps; i++) out.push(...at(i), ...at(i + 1));
  return out;
}

const rect = (w: number, h: number, z: number): number[] => [-w, -h, z, w, -h, z, w, -h, z, w, h, z, w, h, z, -w, h, z, -w, h, z, -w, -h, z];
const spokes = (points: number[][], z0: number, k: number): number[] => points.flatMap(([x = 0, y = 0]) => [x * k, y * k, z0, x, y, -1]);
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const COMPASS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

const SHAPES = {
  pyramid: [...rect(1, 1, -1), ...spokes(CORNERS, 0, 0), -0.4, 1.12, -1, 0, 1.7, -1, 0, 1.7, -1, 0.4, 1.12, -1, 0.4, 1.12, -1, -0.4, 1.12, -1],
  box: [...rect(1, 1, 0), ...rect(1, 1, -1), ...spokes(CORNERS, 0, 1)],
  cone: [...circle(1, -1, 32), ...spokes(COMPASS, 0, 0)],
  rays: COMPASS.flatMap(([x = 0, y = 0]) => [x, y, -0.45, x, y, -1]),
  line: [0, 0, 0, 0, 0, -1],
  ball: [...circle(1, 0, 48), ...circle(1, 0, 48, 'x'), ...circle(1, 0, 48, 'y')],
};
type Shape = keyof typeof SHAPES;
const SMALL: Record<SceneMark['kind'], Shape | null> = { camera: 'pyramid', spot: 'cone', sun: 'rays', point: null };

const v = new THREE.Vector3();
const w = new THREE.Vector3();
const eye = new THREE.Vector3();
const to = new THREE.Vector3();
const up = new THREE.Vector3();
const turn = new THREE.Matrix4();
const ray = new THREE.Ray();
const drawn = new THREE.Vector4();

interface Badge { node: HTMLButtonElement; wire: LineSegments2 | null; shape: Shape | null; mark: SceneMark }
interface Held { id: number; mark: SceneMark; aim: boolean; x: number; y: number; moved: boolean; plane: THREE.Plane; off: THREE.Vector3; from: ScenePlace }

let current: SceneObjects | null = null;
const waiting = new Set<(o: SceneObjects) => void>();

export const sceneObjects = (): SceneObjects | null => current;

export function whenSceneObjects(fn: (o: SceneObjects) => void): void {
  if (current) fn(current);
  else waiting.add(fn);
}

/** The lights and cameras of the model as things in the 3D view: badges that are pressed and dragged, thin lines that show where they point, arrows on the chosen one. */
export class SceneObjects {
  readonly group = new THREE.Group();
  readonly handles: MoveHandles;
  private readonly layer = document.createElement('div');
  private readonly aim = document.createElement('button');
  private readonly badges = new Map<string, Badge>();
  private readonly geometries = new Map<Shape, LineSegmentsGeometry>();
  private readonly quiet = this.pen(1.5, 0.6);
  private readonly bright = this.pen(2, 0.95);
  private readonly thin = this.pen(1.5, 0.55);
  private readonly full: Record<'pyramid' | 'box' | 'cone' | 'line' | 'ball', LineSegments2>;
  private look: SceneMarksLook = { shown: false, marks: [], chosen: null, through: null };
  private live: { key: string; place: ScenePlace } | null = null;
  private held: Held | null = null;
  private port: ScenePort | null = null;
  private wantedAt = '';
  private readonly key: (e: KeyboardEvent) => void;

  constructor(private readonly h: SceneObjectsHost) {
    this.group.name = 'scene-objects';
    this.layer.className = 'fb-marks';
    this.layer.hidden = true;
    this.aim.className = 'fb-aim';
    this.aim.type = 'button';
    this.aim.hidden = true;
    this.layer.append(this.aim);
    h.canvas.append(this.layer);
    this.full = { pyramid: this.wire('pyramid', this.bright), box: this.wire('box', this.bright), cone: this.wire('cone', this.thin), line: this.wire('line', this.thin), ball: this.wire('ball', this.thin) };
    for (const part of Object.values(this.full)) part.visible = false;
    this.group.add(...Object.values(this.full));
    h.scene.add(this.group);
    this.handles = new MoveHandles({ ...h, own: { port: () => ({ begin: (handle) => this.session(handle) }), cursor: 'is-on-mark' } });
    this.layer.addEventListener('pointerdown', (e) => this.down(e));
    this.layer.addEventListener('pointermove', (e) => this.move(e));
    this.layer.addEventListener('pointerup', (e) => this.lift(e));
    this.layer.addEventListener('pointercancel', () => this.drop(false));
    this.layer.addEventListener('lostpointercapture', () => this.drop(false));
    this.layer.addEventListener('dblclick', (e) => {
      const mark = this.markOf(e.target);
      e.stopPropagation();
      if (mark) this.port?.open(mark.thing);
    });
    this.layer.addEventListener('keydown', (e) => {
      const mark = this.markOf(e.target);
      if (!mark) return;
      if (e.key === 'Delete' || e.key === 'Backspace') this.port?.remove(mark.thing);
      else if (e.key === 'Enter' || e.key === ' ') this.port?.choose(mark.thing);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    this.key = (e) => {
      if (e.key !== 'Escape' || !this.held?.moved) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.drop(false);
    };
    window.addEventListener('keydown', this.key, true);
    this.setInk(h.ink);
    current = this;
    for (const fn of waiting) fn(this);
    waiting.clear();
  }

  setPort(port: ScenePort): void {
    this.port = port;
    this.aim.title = port.words.aim;
    this.aim.setAttribute('aria-label', port.words.aim);
  }

  setInk(ink: SceneInk): void {
    this.h.ink = ink;
    this.quiet.color.copy(ink.ghost);
    this.bright.color.copy(ink.select);
    this.thin.color.copy(ink.select);
    this.handles?.setInk(ink);
    this.h.invalidate();
  }

  set(look: SceneMarksLook): void {
    this.look = look;
    if (this.held && !look.marks.some((m) => sameThing(m.thing, this.held?.mark.thing ?? null))) this.held = null;
    if (!this.held && !this.handles.held) this.live = null;
    this.layer.hidden = !look.shown;
    this.group.visible = look.shown;
    const seen = new Set<string>();
    for (const mark of look.marks) {
      const key = keyOf(mark.thing);
      seen.add(key);
      this.paint(this.badges.get(key) ?? this.make(key, mark), mark);
    }
    for (const [key, badge] of this.badges) {
      if (seen.has(key)) continue;
      badge.node.remove();
      if (badge.wire) this.group.remove(badge.wire);
      this.badges.delete(key);
    }
    this.wantedAt = '';
    this.h.rig.keepDeep(look.shown ? look.marks.filter((m) => m.thing.what === 'light' || sameThing(m.thing, look.chosen)).map((m) => new THREE.Vector3().fromArray(m.position)) : []);
    this.h.invalidate();
  }

  /** The middle of these parts in the view's axes. */
  middleOf(ids: string[]): number[] | null {
    const box = this.h.model.visibleBox(new Set(ids));
    return box.isEmpty() ? null : box.getCenter(new THREE.Vector3()).toArray();
  }

  /** Moves the view back until the model and every light are in it. */
  showAll(): void {
    const box = this.h.model.visibleBox();
    for (const m of this.look.marks) if (m.thing.what === 'light') box.expandByPoint(v.fromArray(this.placeOf(m).position));
    if (!box.isEmpty()) this.h.rig.frame(box, null, true);
  }

  /** While fn is set the view does not turn, pan or zoom by hand; each try calls fn. */
  hold(fn: (() => void) | null): void {
    this.h.rig.blocked = fn;
  }

  /** Shows a mark at another place while a slider or the pad moves it; the next set() ends that. */
  follow(thing: SceneThing, place: ScenePlace): void {
    this.live = { key: keyOf(thing), place };
    this.h.invalidate();
  }

  /** Shows the chosen spot's cone at another width until the next set(). */
  widen(angle: number): void {
    const mark = this.chosen();
    if (mark) mark.angle = angle;
    this.h.invalidate();
  }

  get dragging(): boolean {
    return this.held !== null || this.handles.held;
  }

  pressedNothing(): void {
    if (this.look.shown && this.look.chosen) this.port?.choose(null);
  }

  handleAt(x: number, y: number): { index: number; away: number } | null {
    return this.group.visible && !this.held ? this.handles.nearest(x, y) : null;
  }

  frame(): void {
    if (!this.look.shown) { this.handles.group.visible = false; return; }
    const { width, height } = this.h.size();
    const chosen = this.chosen();
    for (const { node, wire, mark } of this.badges.values()) {
      const place = this.placeOf(mark);
      const inside = this.within(mark, place);
      const at = this.onScreen(place.position, width, height);
      const pinned = mark.thing.what === 'light' || mark === chosen;
      const show = !inside && (at.inside || pinned);
      if (node.hidden === show) node.hidden = !show;
      if (show) {
        node.classList.toggle('is-away', !at.inside);
        node.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
      }
      if (!wire) continue;
      wire.visible = !inside && !(mark === chosen && mark.kind !== 'sun');
      if (!wire.visible) continue;
      const unit = this.pixel(place.position, height);
      const size = WIRE_PX[mark.kind];
      this.stand(wire, place, mark.up, size[0] * unit / 2, size[1] * unit / 2, size[2] * unit);
    }
    this.frameChosen(chosen, width, height);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.key, true);
    this.handles.dispose();
    for (const g of this.geometries.values()) g.dispose();
    for (const m of [this.quiet, this.bright, this.thin]) m.dispose();
    this.layer.remove();
    if (current === this) current = null;
  }

  private frameChosen(chosen: SceneMark | null, width: number, height: number): void {
    for (const part of Object.values(this.full)) part.visible = false;
    const at = chosen ? this.placeOf(chosen) : null;
    const place = chosen && at && !this.within(chosen, at) ? at : null;
    const aims = !!place && chosen?.kind !== 'point';
    if (this.aim.hidden === aims) this.aim.hidden = !aims;
    if (!chosen || !place) {
      if (!this.handles.held && this.wantedAt !== 'none') { this.wantedAt = 'none'; this.handles.stand(null); }
      return;
    }
    const far = Math.max(LEAST, eye.fromArray(place.position).distanceTo(to.fromArray(place.target)));
    const tan = Math.tan(THREE.MathUtils.degToRad(Math.min(chosen.angle, 170)) / 2) * far;
    if (chosen.kind === 'camera') this.stand(chosen.orthographic ? this.full.box : this.full.pyramid, place, chosen.up, tan * (chosen.aspect ?? width / height), tan, far);
    if (chosen.kind === 'spot') this.stand(this.full.cone, place, chosen.up, tan, tan, far);
    if (aims) this.stand(this.full.line, place, chosen.up, 1, 1, far);
    if (chosen.range > 0 && chosen.kind !== 'sun' && chosen.kind !== 'camera') this.stand(this.full.ball, place, chosen.up, chosen.range, chosen.range, chosen.range);
    if (aims) {
      const spot = this.onScreen(place.target, width, height);
      this.aim.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`;
      this.aim.classList.toggle('is-away', !spot.inside);
    }
    if (this.handles.held) return;
    const reach = this.pixel(place.position, height) * ARROWS_PX;
    const now = `${place.position.map((n) => n.toFixed(2)).join()}:${reach.toPrecision(2)}`;
    if (now === this.wantedAt) return;
    this.wantedAt = now;
    this.handles.stand({ point: place.position.slice(), axes: [], reach });
  }

  private chosen(): SceneMark | null {
    const c = this.look.chosen;
    return c ? this.badges.get(keyOf(c))?.mark ?? null : null;
  }

  /** The eye is in this camera, so its mark would only stand in the way. */
  private within(mark: SceneMark, place: ScenePlace): boolean {
    if (mark.thing.what !== 'camera') return false;
    const { camera, distance } = this.h.rig;
    return mark.thing.name === this.look.through || camera.position.distanceTo(v.fromArray(place.position)) < distance * 0.04;
  }

  private placeOf(mark: SceneMark): ScenePlace {
    return this.live && this.live.key === keyOf(mark.thing) ? this.live.place : mark;
  }

  private pixel(p: number[], height: number): number {
    const camera = this.h.rig.camera;
    const m = camera.projectionMatrix.elements;
    const depth = m[11] === 0 ? 1 : Math.max(1, -v.fromArray(p).applyMatrix4(camera.matrixWorldInverse).z);
    return (2 * depth) / ((m[5] ?? 1) * height);
  }

  private onScreen(p: number[], width: number, height: number): { x: number; y: number; inside: boolean } {
    const camera = this.h.rig.camera;
    v.fromArray(p).applyMatrix4(camera.matrixWorldInverse);
    const behind = camera.projectionMatrix.elements[11] !== 0 && v.z > -0.5;
    if (behind) v.z = -Math.max(0.5, Math.abs(v.z));
    v.applyMatrix4(camera.projectionMatrix);
    const dx = (v.x * width) / 2;
    const dy = (-v.y * height) / 2;
    const halfW = Math.max(1, width / 2 - EDGE_PX);
    const halfH = Math.max(1, height / 2 - EDGE_PX);
    const past = Math.max(Math.abs(dx) / (width / 2), Math.abs(dy) / (height / 2));
    if (!behind && past <= 1) return { x: width / 2 + dx, y: height / 2 + dy, inside: true };
    const over = Math.max(Math.abs(dx) / halfW, Math.abs(dy) / halfH, behind ? 1e-3 : 1);
    return { x: width / 2 + dx / over, y: height / 2 + dy / over, inside: false };
  }

  private stand(part: LineSegments2, place: ScenePlace, upward: number[], sx: number, sy: number, sz: number): void {
    eye.fromArray(place.position);
    to.fromArray(place.target);
    if (eye.distanceToSquared(to) < 1e-6) to.y -= 1;
    turn.lookAt(eye, to, up.fromArray(upward));
    part.position.copy(eye);
    part.quaternion.setFromRotationMatrix(turn);
    part.scale.set(Math.max(sx, 1e-3), Math.max(sy, 1e-3), Math.max(sz, 1e-3));
    part.visible = true;
  }

  private pen(px: number, opacity: number): LineMaterial {
    return new LineMaterial({ linewidth: px, worldUnits: false, transparent: true, opacity, depthWrite: false });
  }

  private wire(shape: Shape, material: LineMaterial): LineSegments2 {
    let geometry = this.geometries.get(shape);
    if (!geometry) {
      geometry = new LineSegmentsGeometry();
      geometry.setPositions(SHAPES[shape]);
      this.geometries.set(shape, geometry);
    }
    const line = new LineSegments2(geometry, material);
    line.frustumCulled = false;
    line.renderOrder = 28;
    line.onBeforeRender = (renderer) => { renderer.getViewport(drawn); material.resolution.set(drawn.z, drawn.w); };
    return line;
  }

  private make(key: string, mark: SceneMark): Badge {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'fb-mark';
    node.dataset.key = key;
    node.dataset.what = mark.thing.what;
    node.tabIndex = -1;
    const face = document.createElement('span');
    face.className = 'fb-mark-face';
    const name = document.createElement('span');
    name.className = 'fb-mark-name';
    name.dataset.noI18n = '';
    node.append(face, name);
    this.layer.append(node);
    const badge: Badge = { node, wire: null, shape: null, mark };
    this.badges.set(key, badge);
    return badge;
  }

  private paint(badge: Badge, mark: SceneMark): void {
    const { node } = badge;
    const on = sameThing(mark.thing, this.look.chosen);
    const face = node.firstElementChild as HTMLElement;
    if (badge.mark.glyph !== mark.glyph || !face.childElementCount) face.innerHTML = mark.glyph;
    badge.mark = mark;
    const name = node.lastElementChild as HTMLElement;
    if (name.textContent !== mark.thing.name) name.textContent = mark.thing.name;
    node.setAttribute('aria-label', mark.label);
    node.setAttribute('aria-pressed', String(on));
    node.classList.toggle('is-on', on);
    node.classList.toggle('is-off', !mark.enabled);
    node.tabIndex = on ? 0 : -1;
    if (mark.colour) node.style.setProperty('--mark-light', mark.colour);
    const c = new THREE.Color(mark.colour || '#ffffff').getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    node.classList.toggle('is-deep', c.l < 0.45);
    const shape = SMALL[mark.kind];
    if (shape !== badge.shape) {
      if (badge.wire) this.group.remove(badge.wire);
      badge.shape = shape;
      badge.wire = shape ? this.wire(shape, this.quiet) : null;
      if (badge.wire) this.group.add(badge.wire);
    }
    if (badge.wire) badge.wire.material = on ? this.bright : this.quiet;
  }

  private markOf(at: EventTarget | null): SceneMark | null {
    const key = at instanceof Element ? at.closest<HTMLElement>('.fb-mark')?.dataset.key : undefined;
    return key ? this.badges.get(key)?.mark ?? null : null;
  }

  private down(e: PointerEvent): void {
    if (e.button !== 0 || this.held) return;
    const aim = e.target instanceof Element && this.aim.contains(e.target);
    const mark = aim ? this.chosen() : this.markOf(e.target);
    if (!mark) return;
    e.stopPropagation();
    if (!sameThing(mark.thing, this.look.chosen)) this.port?.choose(mark.thing);
    const node = aim ? this.aim : this.badges.get(keyOf(mark.thing))?.node;
    node?.setPointerCapture(e.pointerId);
    const place = this.placeOf(mark);
    const from = { position: place.position.slice(), target: place.target.slice() };
    const point = w.fromArray(aim ? from.target : from.position);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.h.rig.forward, point);
    const { x, y } = this.at(e);
    const start = this.h.rig.ray(x, y, ray).intersectPlane(plane, new THREE.Vector3());
    const { width, height } = this.h.size();
    const seen = this.onScreen(point.toArray(), width, height).inside;
    this.held = { id: e.pointerId, mark, aim, x, y, moved: false, plane, off: start && seen && !aim ? point.clone().sub(start) : new THREE.Vector3(), from };
  }

  private move(e: PointerEvent): void {
    const g = this.held;
    if (!g || g.id !== e.pointerId) return;
    e.stopPropagation();
    const { x, y } = this.at(e);
    if (!g.moved && Math.hypot(x - g.x, y - g.y) < (byFinger() ? SLOP * 2 : SLOP)) return;
    g.moved = true;
    this.layer.classList.add('is-dragging');
    const spot = (g.aim ? this.h.surfaceAt(x, y) : null) ?? this.h.rig.ray(x, y, ray).intersectPlane(g.plane, v)?.add(g.off) ?? null;
    if (!spot) return;
    const there = spot.toArray().map((n) => Math.round(n * 100) / 100);
    this.show(g.mark, g.aim ? { position: g.from.position, target: there } : { position: there, target: g.from.target });
  }

  private lift(e: PointerEvent): void {
    if (this.held?.id !== e.pointerId) return;
    e.stopPropagation();
    this.drop(true);
  }

  private drop(keep: boolean): void {
    const g = this.held;
    if (!g) return;
    this.held = null;
    this.layer.classList.remove('is-dragging');
    if (!g.moved) return;
    this.settle(g.mark, g.aim ? 'target' : 'position', keep);
  }

  private show(mark: SceneMark, place: ScenePlace): void {
    this.live = { key: keyOf(mark.thing), place };
    this.port?.preview(mark.thing, place);
    this.h.invalidate();
  }

  private settle(mark: SceneMark, which: 'position' | 'target', keep: boolean): void {
    const place = this.live?.place;
    this.live = null;
    if (keep && place) this.port?.commit(mark.thing, { [which]: place[which] });
    else this.port?.preview(mark.thing, null);
    this.h.invalidate();
  }

  private session(handle: number): MoveSession | null {
    const mark = this.chosen();
    if (!mark) return null;
    const axes = handleAxes(handle);
    const from = { position: mark.position.slice(), target: mark.target.slice() };
    return {
      ids: [],
      move: (along) => {
        const there = from.position.slice();
        axes.forEach((axis, i) => { there[axis] = (there[axis] ?? 0) + (along[i] ?? 0); });
        this.show(mark, { position: there, target: from.target });
        return along;
      },
      drop: () => {
        this.settle(mark, 'position', true);
        return Promise.resolve();
      },
      cancel: () => this.settle(mark, 'position', false),
    };
  }

  private at(e: MouseEvent): { x: number; y: number } {
    const r = this.h.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
}
