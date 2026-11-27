import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { CameraRig } from './camera';
import type { ModelScene } from './model-scene';
import { handlesOn, movePort, onHandles, type MoveSession } from './move-hub';
import type { SceneInk } from './tokens';
import { onDial, type DialSpec } from './turn-hub';

const LINE_PX = 3;
const HOVER_PX = 5;
const HIT_PX = 9;
const LONGER = 1.6;
const SHORTEST = 30;
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const X = new THREE.Vector3(1, 0, 0);
const ON_HANDLE = 'is-on-handle';
const ARROW =[0, 0, 0, 1, 0, 0, 0.86, 0.06, 0, 1, 0, 0, 0.86, -0.06, 0];

export interface HandlesHost {
  scene: THREE.Scene;
  canvas: HTMLCanvasElement;
  rig: CameraRig;
  model: ModelScene;
  ink: SceneInk;
  size(): { width: number; height: number };
  invalidate(): void;
}

interface Grip { index: number; x: number; y: number; dir: THREE.Vector2; perUnit: number; session: MoveSession }

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const sa = new THREE.Vector2();
const sb = new THREE.Vector2();
const drawn = new THREE.Vector2();

export class MoveHandles {
  readonly group = new THREE.Group();
  private readonly lines: Line2[] = [];
  private readonly materials: LineMaterial[] = [];
  private readonly centre = new THREE.Vector3();
  private length = SHORTEST;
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
      line.onBeforeRender = (renderer) => { material.resolution.copy(renderer.getSize(drawn)); };
      this.group.add(line);
      this.lines.push(line);
      this.materials.push(material);
    });
    h.scene.add(this.group);
    let hoverAt: { x: number; y: number } | null = null;
    let frame = 0;
    const look = (): void => {
      frame = 0;
      const found = hoverAt ? this.hit(hoverAt.x, hoverAt.y) : null;
      this.hover(found);
      h.canvas.classList.toggle(ON_HANDLE, found !== null);
    };
    this.moved = (e: PointerEvent): void => {
      if (e.buttons || (!this.group.visible && this.hovered === null)) return;
      const r = h.canvas.getBoundingClientRect();
      hoverAt = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (!frame) frame = requestAnimationFrame(look);
    };
    h.canvas.addEventListener('pointermove', this.moved);
    onDial((spec) => { this.spec = spec; this.place(); });
    onHandles(() => this.place());
    this.paint();
  }

  setInk(ink: SceneInk): void {
    this.h.ink = ink;
    this.paint();
  }

  hit(x: number, y: number): number | null {
    if (!this.group.visible || this.grip) return null;
    let best: number | null = null;
    let near = HIT_PX;
    AXES.forEach((axis, i) => {
      this.screen(a.copy(this.centre), sa);
      this.screen(b.copy(this.centre).addScaledVector(axis, this.length), sb);
      const d = segmentDistance(x, y, sa, sb);
      if (d < near) { near = d; best = i; }
    });
    return best;
  }

  hover(index: number | null): void {
    if (index === this.hovered) return;
    this.hovered = index;
    this.paint();
  }

  begin(index: number, x: number, y: number): boolean {
    const axis = AXES[index];
    const session = axis ? movePort()?.begin(index) ?? null : null;
    if (!axis || !session) return false;
    this.screen(a.copy(this.centre), sa);
    this.screen(b.copy(this.centre).addScaledVector(axis, this.length), sb);
    const dir = sb.clone().sub(sa);
    const px = dir.length();
    if (px < 1) { session.cancel(); return false; }
    this.grip = { index, x, y, dir: dir.divideScalar(px), perUnit: px / this.length, session };
    this.paint();
    return true;
  }

  move(x: number, y: number): void {
    const g = this.grip;
    const axis = g ? AXES[g.index] : undefined;
    if (!g || !axis) return;
    const raw = ((x - g.x) * g.dir.x + (y - g.y) * g.dir.y) / g.perUnit;
    const along = g.session.move(raw);
    this.group.position.copy(axis).multiplyScalar(along);
    this.matrix.makeTranslation(axis.x * along, axis.y * along, axis.z * along);
    this.h.model.setTurn(g.session.ids, along ? this.matrix : null);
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
    this.lines[0]?.geometry.dispose();
    for (const m of this.materials) m.dispose();
  }

  private end(g: Grip): void {
    if (this.grip !== g) return;
    this.grip = null;
    this.h.model.setTurn([], null);
    this.group.position.set(0, 0, 0);
    this.paint();
  }

  private place(): void {
    const spec = this.spec;
    const show = handlesOn() && spec !== null;
    this.group.visible = show;
    if (show && spec) {
      this.centre.set(spec.point[0] ?? 0, spec.point[1] ?? 0, spec.point[2] ?? 0);
      this.length = Math.max(SHORTEST, spec.reach * LONGER);
      this.lines.forEach((line) => { line.position.copy(this.centre); line.scale.setScalar(this.length); });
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
    this.materials.forEach((m, i) => {
      const lit = this.grip ? this.grip.index === i : this.hovered === i;
      m.color.copy(colours[i] ?? ink.select);
      m.linewidth = lit ? HOVER_PX : LINE_PX;
      m.opacity = this.grip && this.grip.index !== i ? 0.25 : 1;
    });
    this.h.invalidate();
  }
}

function segmentDistance(x: number, y: number, p: THREE.Vector2, q: THREE.Vector2): number {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const len = dx * dx + dy * dy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / len)) : 0;
  return Math.hypot(x - (p.x + t * dx), y - (p.y + t * dy));
}
