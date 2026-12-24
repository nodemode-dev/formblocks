import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { CameraRig } from './camera';
import type { ModelScene } from './model-scene';
import { insideFactor } from './handle-fit';
import { HANDLE_PLANES, handlesOn, movePort, onHandles, type MovePort, type MoveSession } from './move-hub';
import type { SceneInk } from './tokens';
import { nearReach, onTouchFeel, reach, touchFeel } from './touch-hub';
import { onDial, type DialSpec } from './turn-hub';

const LINE_PX = 3;
const HOVER_PX = 5;
const LONGER = 1.6;
const SHORTEST = 30;
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const X = new THREE.Vector3(1, 0, 0);
const ON_HANDLE = 'is-on-handle';
const ARROW =[0, 0, 0, 1, 0, 0, 0.86, 0.06, 0, 1, 0, 0, 0.86, -0.06, 0];
const PLANE_AT = 0.22;
const PLANE_SIZE = 0.2;
const PLANE_FILL = 0.22;
const PLANE_LIT = 0.45;
const EDGE_ON = 0.08;
const SQUARE = [[PLANE_AT, PLANE_AT], [PLANE_AT + PLANE_SIZE, PLANE_AT], [PLANE_AT + PLANE_SIZE, PLANE_AT + PLANE_SIZE], [PLANE_AT, PLANE_AT + PLANE_SIZE]] as const;

interface Plane { u: THREE.Vector3; v: THREE.Vector3; normal: number; corners: THREE.Vector3[] }

const PLANES: Plane[] = HANDLE_PLANES.map(([i, j]) => {
  const u = AXES[i] as THREE.Vector3;
  const v = AXES[j] as THREE.Vector3;
  return { u, v, normal: 3 - i - j, corners: SQUARE.map(([cu, cv]) => u.clone().multiplyScalar(cu).addScaledVector(v, cv)) };
});

export interface HandlesHost {
  scene: THREE.Scene;
  canvas: HTMLElement;
  rig: CameraRig;
  model: ModelScene;
  ink: SceneInk;
  size(): { width: number; height: number };
  invalidate(): void;
  /** Handles of something other than parts: where they stand (`stand`, `show`) and what they move come from here, not from the turn dial. */
  own?: { port(): MovePort | null; cursor?: string };
}

interface Grip { index: number; x: number; y: number; dir: THREE.Vector2; perUnit: number; session: MoveSession; plane: THREE.Plane | null; start: THREE.Vector3 }

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const sa = new THREE.Vector2();
const sb = new THREE.Vector2();
const drawn = new THREE.Vector4();
const ray = new THREE.Ray();
const met = new THREE.Vector3();
const corners = [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()];

export class MoveHandles {
  readonly group = new THREE.Group();
  private readonly basis = new THREE.Group();
  private readonly axes = AXES.map((v) => v.clone());
  private readonly lines: Line2[] = [];
  private readonly materials: LineMaterial[] = [];
  private readonly planeMaterials: LineMaterial[] = [];
  private readonly fills: THREE.MeshBasicMaterial[] = [];
  private readonly planeParts: THREE.Object3D[] = [];
  private readonly centre = new THREE.Vector3();
  private whole = SHORTEST;
  private length = SHORTEST;
  private readonly offFeel: () => void;
  private spec: DialSpec | null = null;
  private hovered: number | null = null;
  private grip: Grip | null = null;
  private readonly matrix = new THREE.Matrix4();
  private readonly moved: (e: PointerEvent) => void;

  constructor(private readonly h: HandlesHost) {
    this.group.name = 'move-handles';
    this.group.visible = false;
    const geometry = new LineGeometry();
    geometry.setPositions(ARROW);
    AXES.forEach((axis) => {
      const material = new LineMaterial({ linewidth: LINE_PX, worldUnits: false, depthTest: false, depthWrite: false, transparent: true });
      const line = new Line2(geometry, material);
      line.renderOrder = 31;
      line.frustumCulled = false;
      line.quaternion.setFromUnitVectors(X, axis);
      line.onBeforeRender = (renderer) => { renderer.getViewport(drawn); material.resolution.set(drawn.z, drawn.w); };
      this.basis.add(line);
      this.lines.push(line);
      this.materials.push(material);
    });
    PLANES.forEach((plane) => {
      const outline = new LineGeometry();
      outline.setPositions([...plane.corners, plane.corners[0] as THREE.Vector3].flatMap((p) => [p.x, p.y, p.z]));
      const material = new LineMaterial({ linewidth: LINE_PX - 1, worldUnits: false, depthTest: false, depthWrite: false, transparent: true });
      const line = new Line2(outline, material);
      line.onBeforeRender = (renderer) => { renderer.getViewport(drawn); material.resolution.set(drawn.z, drawn.w); };
      const surface = new THREE.BufferGeometry().setFromPoints(plane.corners);
      surface.setIndex([0, 1, 2, 0, 2, 3]);
      const fill = new THREE.MeshBasicMaterial({ transparent: true, opacity: PLANE_FILL, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
      const mesh = new THREE.Mesh(surface, fill);
      for (const part of [line, mesh]) {
        part.renderOrder = 30;
        part.frustumCulled = false;
        this.basis.add(part);
        this.planeParts.push(part);
      }
      this.planeMaterials.push(material);
      this.fills.push(fill);
    });
    this.group.add(this.basis);
    h.scene.add(this.group);
    let hoverAt: { x: number; y: number } | null = null;
    let frame = 0;
    const look = (): void => {
      frame = 0;
      const found = hoverAt ? this.hit(hoverAt.x, hoverAt.y) : null;
      this.hover(found);
      h.canvas.classList.toggle(h.own?.cursor ?? ON_HANDLE, found !== null);
    };
    this.moved = (e: PointerEvent): void => {
      if (e.buttons || (!this.group.visible && this.hovered === null)) return;
      const r = h.canvas.getBoundingClientRect();
      hoverAt = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (!frame) frame = requestAnimationFrame(look);
    };
    h.canvas.addEventListener('pointermove', this.moved);
    if (!h.own) {
      onDial((spec) => this.stand(spec));
      onHandles(() => this.place());
    }
    this.offFeel = onTouchFeel(() => { if (!this.grip) this.place(); this.paint(); });
    this.paint();
  }

  get held(): boolean {
    return this.grip !== null;
  }

  /** Arrows of this length in scene units, for handles that keep one size on the screen. */
  stretch(length: number): void {
    if (this.grip || Math.abs(length - this.whole) < length * 1e-3) return;
    this.whole = length;
    this.fit(1);
  }

  /** The same arrows at another point, or none. */
  show(point: number[] | null): void {
    this.stand(point ? { point, axes: [], reach: this.whole / touchFeel().handleScale } : null);
  }

  private get port(): MovePort | null {
    return this.h.own ? this.h.own.port() : movePort();
  }

  stand(spec: DialSpec | null): void {
    this.spec = spec;
    this.place();
  }

  roomFor(): number {
    if (!this.group.visible) return 1;
    return insideFactor({ camera: this.h.rig.camera, ...this.h.size() }, this.centre, this.axes.map((v) => v.clone().multiplyScalar(this.whole)));
  }

  fit(factor: number): void {
    const length = this.whole * factor;
    if (length === this.length) return;
    this.length = length;
    for (const part of [...this.lines, ...this.planeParts]) part.scale.setScalar(length);
  }

  setInk(ink: SceneInk): void {
    this.h.ink = ink;
    this.paint();
  }

  hit(x: number, y: number): number | null {
    return this.nearest(x, y)?.index ?? null;
  }

  nearest(x: number, y: number): { index: number; away: number } | null {
    if (!this.group.visible || this.grip) return null;
    let best: number | null = null;
    let near = reach();
    this.axes.forEach((axis, i) => {
      this.screen(a.copy(this.centre), sa);
      this.screen(b.copy(this.centre).addScaledVector(axis, this.length), sb);
      const d = segmentDistance(x, y, sa, sb);
      if (d < near) { near = d; best = i; }
    });
    if (best !== null && near <= Math.min(nearReach(), reach())) return { index: best, away: near };
    let square: number | null = null;
    let beside = reach();
    PLANES.forEach((plane, i) => {
      if (beside === 0 || this.edgeOn(plane)) return;
      plane.corners.forEach((p, k) => this.screen(a.copy(p).applyQuaternion(this.basis.quaternion).multiplyScalar(this.length).add(this.centre), corners[k] as THREE.Vector2));
      if (inside(x, y, corners)) { square = 3 + i; beside = 0; return; }
      if (reach() <= nearReach()) return;
      corners.forEach((p, k) => {
        const d = segmentDistance(x, y, p, corners[(k + 1) % corners.length] as THREE.Vector2);
        if (d < beside) { beside = d; square = 3 + i; }
      });
    });
    if (square !== null && (best === null || beside < near)) return { index: square, away: beside };
    return best === null ? null : { index: best, away: near };
  }

  private edgeOn(plane: Plane): boolean {
    this.h.rig.camera.getWorldDirection(a);
    return Math.abs(a.dot(this.axes[plane.normal] as THREE.Vector3)) < EDGE_ON;
  }

  hover(index: number | null): void {
    if (index === this.hovered) return;
    this.hovered = index;
    this.paint();
  }

  begin(index: number, x: number, y: number): boolean {
    const plane = PLANES[index - 3];
    if (plane) return this.beginPlane(index, plane, x, y);
    const axis = this.axes[index];
    const session = axis ? this.port?.begin(index) ?? null : null;
    if (!axis || !session) return false;
    this.screen(a.copy(this.centre), sa);
    this.screen(b.copy(this.centre).addScaledVector(axis, this.length), sb);
    const dir = sb.clone().sub(sa);
    const px = dir.length();
    if (px < 1) { session.cancel(); return false; }
    this.grip = { index, x, y, dir: dir.divideScalar(px), perUnit: px / this.length, session, plane: null, start: new THREE.Vector3() };
    this.paint();
    return true;
  }

  private beginPlane(index: number, plane: Plane, x: number, y: number): boolean {
    if (this.edgeOn(plane)) return false;
    const flat = new THREE.Plane().setFromNormalAndCoplanarPoint(this.axes[plane.normal] as THREE.Vector3, this.centre);
    const start = this.h.rig.ray(x, y, ray).intersectPlane(flat, new THREE.Vector3());
    const session = start ? this.port?.begin(index) ?? null : null;
    if (!start || !session) return false;
    this.grip = { index, x, y, dir: new THREE.Vector2(), perUnit: 1, session, plane: flat, start };
    this.paint();
    return true;
  }

  move(x: number, y: number): void {
    const g = this.grip;
    if (!g) return;
    const plane = PLANES[g.index - 3];
    const shift = new THREE.Vector3();
    if (plane && g.plane) {
      if (!this.h.rig.ray(x, y, ray).intersectPlane(g.plane, met)) return;
      met.sub(g.start);
      const pu = a.copy(plane.u).applyQuaternion(this.basis.quaternion);
      const pv = b.copy(plane.v).applyQuaternion(this.basis.quaternion);
      const [u, v] = g.session.move([met.dot(pu), met.dot(pv)]);
      shift.copy(pu).multiplyScalar(u ?? 0).addScaledVector(pv, v ?? 0);
    } else {
      const axis = this.axes[g.index];
      if (!axis) return;
      const raw = ((x - g.x) * g.dir.x + (y - g.y) * g.dir.y) / g.perUnit;
      shift.copy(axis).multiplyScalar(g.session.move([raw])[0] ?? 0);
    }
    this.group.position.copy(shift);
    this.matrix.makeTranslation(shift.x, shift.y, shift.z);
    if (!this.h.own) this.h.model.setTurn(g.session.ids, shift.lengthSq() ? this.matrix : null);
    this.h.invalidate();
  }

  drop(): void {
    const g = this.grip;
    if (!g) return;
    void g.session.drop().then(() => this.end(g));
  }

  cancel(): void {
    const g = this.grip;
    if (!g) return;
    g.session.cancel();
    this.end(g);
  }

  get dragging(): boolean {
    return this.grip !== null;
  }

  dispose(): void {
    this.h.canvas.removeEventListener('pointermove', this.moved);
    this.offFeel();
    this.lines[0]?.geometry.dispose();
    for (const m of [...this.materials, ...this.planeMaterials, ...this.fills]) m.dispose();
    for (const part of this.planeParts) if (part instanceof THREE.Mesh || part instanceof Line2) part.geometry.dispose();
  }

  private end(g: Grip): void {
    if (this.grip !== g) return;
    this.grip = null;
    if (!this.h.own) this.h.model.setTurn([], null);
    this.group.position.set(0, 0, 0);
    this.paint();
  }

  private place(): void {
    const spec = this.spec;
    const show = (this.h.own !== undefined || handlesOn()) && spec !== null;
    this.group.visible = show;
    if (show && spec) {
      this.centre.set(spec.point[0] ?? 0, spec.point[1] ?? 0, spec.point[2] ?? 0);
      this.whole = (this.h.own ? spec.reach : Math.max(SHORTEST, spec.reach * LONGER)) * touchFeel().handleScale;
      this.length = this.whole;
      const f = spec.frame;
      const cols = f && f.length === 3 ? f.map((v) => new THREE.Vector3(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0)) : AXES;
      this.basis.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(cols[0] as THREE.Vector3, cols[1] as THREE.Vector3, cols[2] as THREE.Vector3));
      this.axes.forEach((axis, i) => axis.copy(AXES[i] as THREE.Vector3).applyQuaternion(this.basis.quaternion));
      this.basis.position.copy(this.centre);
      for (const part of [...this.lines, ...this.planeParts]) part.scale.setScalar(this.length);
    }
    this.h.invalidate();
  }

  private screen(p: THREE.Vector3, out: THREE.Vector2): THREE.Vector2 {
    const { width, height } = this.h.size();
    const v = p.add(this.group.position).project(this.h.rig.camera);
    return out.set(((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height);
  }

  private paint(): void {
    const ink = this.h.ink;
    const colours = [ink.axisX, ink.axisY, ink.axisZ];
    const scale = touchFeel().handleScale;
    this.materials.forEach((m, i) => {
      const lit = this.grip ? this.grip.index === i : this.hovered === i;
      m.color.copy(colours[i] ?? ink.select);
      m.linewidth = (lit ? HOVER_PX : LINE_PX) * scale;
      m.opacity = this.grip && this.grip.index !== i ? 0.25 : 1;
    });
    PLANES.forEach((plane, i) => {
      const index = 3 + i;
      const lit = this.grip ? this.grip.index === index : this.hovered === index;
      const dim = this.grip !== null && this.grip.index !== index;
      const colour = colours[plane.normal] ?? ink.select;
      const line = this.planeMaterials[i];
      const fill = this.fills[i];
      if (line) { line.color.copy(colour); line.linewidth = (lit ? HOVER_PX - 1 : LINE_PX - 1) * scale; line.opacity = dim ? 0.25 : 1; }
      if (fill) { fill.color.copy(colour); fill.opacity = dim ? 0.06 : lit ? PLANE_LIT : PLANE_FILL; }
    });
    this.h.invalidate();
  }
}

function inside(x: number, y: number, poly: THREE.Vector2[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const p = poly[i] as THREE.Vector2;
    const q = poly[j] as THREE.Vector2;
    if ((p.y > y) !== (q.y > y) && x < ((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x) hit = !hit;
  }
  return hit;
}

function segmentDistance(x: number, y: number, p: THREE.Vector2, q: THREE.Vector2): number {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const len = dx * dx + dy * dy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / len)) : 0;
  return Math.hypot(x - (p.x + t * dx), y - (p.y + t * dy));
}
