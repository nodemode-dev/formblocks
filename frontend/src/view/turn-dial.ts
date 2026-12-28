import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { DIAL_CENTRE, DIAL_SHIFT, type DialSpec, type DialState } from './turn-hub';
import { insideFactor, type FitView } from './handle-fit';
import type { SceneInk } from './tokens';
import { reach, touchFeel } from './touch-hub';

const SEGMENTS = 96;
const FIT_EVERY = 8;
const LINE_PX = 2.5;
const HOVER_PX = 4.5;
const DIMMED = 0.25;
const WIDER = 1.15;
const PAD = 8;
const EDGE_ON = 0.2;
const NUDGE = 1e-3;
const Z = new THREE.Vector3(0, 0, 1);
const DOT_PX = 12;
const DOT_HOVER_PX = 16;
const DOT_MORE_PX = 1;
const SHAFT = 0.55;
const SHAFT_FROM = 0.12;
const SHAFT_SHORTEST_PX = 14;
const SHAFT_ARROW = [0, 0, 0, 1, 0, 0, 0.84, 0.07, 0, 1, 0, 0, 0.84, -0.07, 0];
const X = new THREE.Vector3(1, 0, 0);
const UNIT_AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const SHAFT_NAMES = ['x', 'y', 'z'];

function dotTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#000000';
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2 - 12, 0, Math.PI * 2);
    g.fill();
  }
  return new THREE.CanvasTexture(canvas);
}

interface Ring {
  line: Line2;
  material: LineMaterial;
  axis: THREE.Vector3;
  name: string;
}

interface Grip {
  ring: number;
  plane: boolean;
  last: number;
  total: number;
  ref: THREE.Vector3;
  pressX: number;
  pressY: number;
  slope: THREE.Vector2;
}

const unit: number[] = [];
for (let i = 0; i <= SEGMENTS; i++) {
  const a = (i / SEGMENTS) * Math.PI * 2;
  unit.push(Math.cos(a), Math.sin(a), 0);
}

const at = new THREE.Vector3();
const next = new THREE.Vector3();
const lifted = new THREE.Vector3();
const hitPoint = new THREE.Vector3();
const plane = new THREE.Plane();
const spare = new THREE.Vector2();
const spare2 = new THREE.Vector2();
const drawn = new THREE.Vector4();

export class TurnDial {
  readonly group = new THREE.Group();
  private readonly rings: Ring[] = [];
  private spec: DialSpec | null = null;
  private state: DialState = { active: null, blocked: false, up: [0, 0, 0] };
  private hovered: number | null = null;
  private readonly centre = new THREE.Vector3();
  private whole = 0;
  private radius = 0;
  private grip: Grip | null = null;
  private readonly dot: THREE.Points;
  private readonly dotMaterial: THREE.PointsMaterial;
  private readonly shafts: Ring[] = [];

  constructor(private ink: SceneInk, private readonly changed: () => void) {
    this.group.name = 'pivot-dial';
    this.group.visible = false;
    const dotGeometry = new THREE.BufferGeometry();
    dotGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    this.dotMaterial = new THREE.PointsMaterial({ size: DOT_PX, sizeAttenuation: false, map: dotTexture(), alphaTest: 0.5, depthTest: false, depthWrite: false, transparent: true });
    this.dot = new THREE.Points(dotGeometry, this.dotMaterial);
    this.dot.renderOrder = 31;
    this.dot.frustumCulled = false;
    this.group.add(this.dot);
    const geometry = new LineGeometry();
    geometry.setPositions(unit);
    for (let i = 0; i < 3; i++) {
      const material = new LineMaterial({ linewidth: LINE_PX, worldUnits: false, depthTest: false, depthWrite: false, transparent: true });
      const line = new Line2(geometry, material);
      line.renderOrder = 30;
      line.frustumCulled = false;
      line.visible = false;
      line.onBeforeRender = (renderer) => { renderer.getViewport(drawn); material.resolution.set(drawn.z, drawn.w); };
      this.group.add(line);
      this.rings.push({ line, material, axis: new THREE.Vector3(0, 1, 0), name: '' });
    }
    const arrow = new LineGeometry();
    arrow.setPositions(SHAFT_ARROW);
    SHAFT_NAMES.forEach((name, i) => {
      const material = new LineMaterial({ linewidth: LINE_PX, worldUnits: false, depthTest: false, depthWrite: false, transparent: true });
      const line = new Line2(arrow, material);
      line.renderOrder = 31;
      line.frustumCulled = false;
      line.visible = false;
      line.onBeforeRender = (renderer) => { renderer.getViewport(drawn); material.resolution.set(drawn.z, drawn.w); };
      this.group.add(line);
      this.shafts.push({ line, material, axis: (UNIT_AXES[i] as THREE.Vector3).clone(), name });
    });
  }

  get shown(): boolean {
    return this.group.visible;
  }

  setInk(ink: SceneInk): void {
    this.ink = ink;
    this.paint();
  }

  show(spec: DialSpec | null): void {
    this.spec = spec;
    this.grip = null;
    this.hovered = null;
    if (!spec || (!spec.axes.length && !spec.shift)) {
      this.group.visible = false;
      this.changed();
      return;
    }
    this.centre.set(spec.point[0] ?? 0, spec.point[1] ?? 0, spec.point[2] ?? 0);
    this.whole = (spec.reach * WIDER + PAD) * touchFeel().handleScale;
    this.radius = this.whole;
    this.rings.forEach((r, i) => {
      const a = spec.axes[i];
      r.line.visible = !!a;
      if (!a) return;
      r.name = a.name;
      r.axis.set(a.axis[0] ?? 0, a.axis[1] ?? 0, a.axis[2] ?? 0).normalize();
      r.line.quaternion.setFromUnitVectors(Z, r.axis);
      r.line.position.copy(this.centre);
      r.line.scale.setScalar(this.radius);
    });
    const f = spec.frame;
    this.shafts.forEach((s, i) => {
      s.line.visible = !!spec.shift;
      const c = f && f.length === 3 ? f[i] : undefined;
      s.axis.copy(c ? at.set(c[0] ?? 0, c[1] ?? 0, c[2] ?? 0) : (UNIT_AXES[i] as THREE.Vector3)).normalize();
      s.line.quaternion.setFromUnitVectors(X, s.axis);
      s.line.position.copy(this.centre);
      s.line.scale.setScalar(this.radius * SHAFT);
    });
    this.dot.position.copy(this.centre);
    this.group.visible = true;
    this.paint();
  }

  get held(): boolean {
    return this.state.active !== null;
  }

  resized(): void {
    const spec = this.spec;
    if (!spec || !this.group.visible) { this.paint(); return; }
    this.whole = (spec.reach * WIDER + PAD) * touchFeel().handleScale;
    this.fit(1);
    this.paint();
  }

  roomFor(view: FitView): number {
    if (!this.group.visible) return 1;
    const tips: THREE.Vector3[] = [];
    for (const r of this.rings) {
      if (!r.line.visible) continue;
      for (let i = 0; i < SEGMENTS; i += FIT_EVERY) tips.push(new THREE.Vector3(unit[i * 3] ?? 0, unit[i * 3 + 1] ?? 0, 0).multiplyScalar(this.whole).applyQuaternion(r.line.quaternion));
    }
    if (!tips.length) for (const s of this.shafts) if (s.line.visible) tips.push(s.axis.clone().multiplyScalar(this.whole * SHAFT));
    return insideFactor(view, this.centre, tips);
  }

  fit(factor: number): void {
    const radius = this.whole * factor;
    if (radius === this.radius) return;
    this.radius = radius;
    for (const r of this.rings) r.line.scale.setScalar(radius);
    for (const s of this.shafts) s.line.scale.setScalar(radius * SHAFT);
  }

  get point(): THREE.Vector3 {
    return this.centre;
  }

  moveTo(point: THREE.Vector3): void {
    this.centre.copy(point);
    for (const r of [...this.rings, ...this.shafts]) r.line.position.copy(point);
    this.dot.position.copy(point);
    this.changed();
  }

  shiftAxis(index: number): THREE.Vector3 | null {
    const s = this.shafts[index];
    return s && s.line.visible ? s.axis : null;
  }

  private shaftHit(x: number, y: number, camera: THREE.Camera, width: number, height: number): number | null {
    let best: number | null = null;
    let near = reach();
    const base = lifted.copy(this.centre).add(this.group.position);
    this.shafts.forEach((s, i) => {
      if (!s.line.visible) return;
      const length = this.radius * SHAFT;
      const from = this.screen(next.copy(base).addScaledVector(s.axis, length * SHAFT_FROM), camera, width, height, spare).clone();
      const to = this.screen(next.copy(base).addScaledVector(s.axis, length), camera, width, height, spare2);
      if (from.distanceTo(to) < SHAFT_SHORTEST_PX) return;
      const d = segmentDistance(x, y, from, to);
      if (d < near) { near = d; best = DIAL_SHIFT + i; }
    });
    return best;
  }

  centreHit(x: number, y: number, camera: THREE.Camera, width: number, height: number): boolean {
    if (!this.group.visible) return false;
    return this.screen(lifted.copy(this.centre).add(this.group.position), camera, width, height, spare).distanceTo(spare2.set(x, y)) <= reach() + DOT_MORE_PX;
  }

  setState(state: DialState): void {
    this.state = state;
    this.group.position.set(state.up[0] ?? 0, state.up[1] ?? 0, state.up[2] ?? 0);
    if (state.active === null) this.grip = null;
    this.paint();
  }

  hover(index: number | null): void {
    if (index === this.hovered) return;
    this.hovered = index;
    this.paint();
  }

  hit(x: number, y: number, camera: THREE.Camera, width: number, height: number): number | null {
    if (!this.group.visible) return null;
    if (this.centreHit(x, y, camera, width, height)) return DIAL_CENTRE;
    const shaft = this.shaftHit(x, y, camera, width, height);
    if (shaft !== null) return shaft;
    return this.ringNear(x, y, camera, width, height)?.index ?? null;
  }

  ringNear(x: number, y: number, camera: THREE.Camera, width: number, height: number): { index: number; away: number } | null {
    if (!this.group.visible) return null;
    let best: number | null = null;
    let near = reach();
    this.rings.forEach((r, index) => {
      if (!r.line.visible) return;
      const from = this.screen(this.ringPoint(r, 0, at), camera, width, height, spare).clone();
      for (let i = 1; i <= SEGMENTS; i++) {
        const to = this.screen(this.ringPoint(r, i, next), camera, width, height, spare2);
        const d = segmentDistance(x, y, from, to);
        if (d < near) { near = d; best = index; }
        from.copy(to);
      }
    });
    return best === null ? null : { index: best, away: near };
  }

  begin(index: number, x: number, y: number, ray: THREE.Ray, camera: THREE.Camera, width: number, height: number): void {
    const r = this.rings[index];
    if (!r) return;
    const centre = lifted.copy(this.centre).add(this.group.position);
    const facing = Math.abs(ray.direction.dot(r.axis)) > EDGE_ON;
    const grip: Grip = { ring: index, plane: false, last: 0, total: 0, ref: new THREE.Vector3(), pressX: x, pressY: y, slope: new THREE.Vector2() };
    if (facing && ray.intersectPlane(plane.setFromNormalAndCoplanarPoint(r.axis, centre), hitPoint)) {
      grip.plane = true;
      grip.ref.copy(hitPoint).sub(centre);
    } else {
      let closest = 0;
      let near = Infinity;
      for (let i = 0; i < SEGMENTS; i++) {
        const d = this.screen(this.ringPoint(r, i, at), camera, width, height, spare).distanceTo(spare2.set(x, y));
        if (d < near) { near = d; closest = i; }
      }
      const p = this.ringPoint(r, closest, new THREE.Vector3());
      const tangent = next.copy(r.axis).cross(at.copy(p).sub(centre));
      const a = this.screen(p, camera, width, height, new THREE.Vector2());
      const b = this.screen(p.clone().addScaledVector(tangent, NUDGE), camera, width, height, new THREE.Vector2());
      grip.slope.copy(b.sub(a)).divideScalar(NUDGE);
    }
    this.grip = grip;
  }

  angle(x: number, y: number, ray: THREE.Ray): number {
    const g = this.grip;
    const r = g ? this.rings[g.ring] : undefined;
    if (!g || !r) return 0;
    if (!g.plane) {
      const len = g.slope.lengthSq();
      return len > 0 ? THREE.MathUtils.radToDeg(((x - g.pressX) * g.slope.x + (y - g.pressY) * g.slope.y) / len) : 0;
    }
    const centre = lifted.copy(this.centre).add(this.group.position);
    if (!ray.intersectPlane(plane.setFromNormalAndCoplanarPoint(r.axis, centre), hitPoint)) return THREE.MathUtils.radToDeg(g.total);
    const v = hitPoint.sub(centre);
    const a = Math.atan2(at.copy(g.ref).cross(v).dot(r.axis), g.ref.dot(v));
    let d = a - g.last;
    if (d > Math.PI) d -= Math.PI * 2;
    else if (d < -Math.PI) d += Math.PI * 2;
    g.total += d;
    g.last = a;
    return THREE.MathUtils.radToDeg(g.total);
  }

  axisOf(index: number): number[] | null {
    return this.spec?.axes[index]?.axis ?? null;
  }

  dispose(): void {
    this.rings[0]?.line.geometry.dispose();
    for (const r of this.rings) r.material.dispose();
    this.shafts[0]?.line.geometry.dispose();
    for (const s of this.shafts) s.material.dispose();
    this.dot.geometry.dispose();
    this.dotMaterial.map?.dispose();
    this.dotMaterial.dispose();
  }

  private ringPoint(r: Ring, i: number, out: THREE.Vector3): THREE.Vector3 {
    out.set(unit[i * 3] ?? 0, unit[i * 3 + 1] ?? 0, 0).multiplyScalar(this.radius).applyQuaternion(r.line.quaternion);
    return out.add(this.centre).add(this.group.position);
  }

  private screen(p: THREE.Vector3, camera: THREE.Camera, width: number, height: number, out: THREE.Vector2): THREE.Vector2 {
    const v = at.copy(p).project(camera);
    return out.set(((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height);
  }

  private colourOf(name: string): THREE.Color {
    if (name === 'x') return this.ink.axisX;
    if (name === 'y') return this.ink.axisY;
    if (name === 'z') return this.ink.axisZ;
    return this.ink.select;
  }

  private paint(): void {
    const active = this.state.active;
    const scale = touchFeel().handleScale;
    this.rings.forEach((r, i) => {
      const lit = active === i || (active === null && this.hovered === i);
      r.material.color.copy(this.state.blocked && active === i ? this.ink.blocked : this.colourOf(r.name));
      r.material.linewidth = (lit ? HOVER_PX : LINE_PX) * scale;
      r.material.opacity = active !== null && active !== i ? DIMMED : 1;
    });
    this.shafts.forEach((s, i) => {
      const index = DIAL_SHIFT + i;
      const on = active === index || (active === null && this.hovered === index);
      s.material.color.copy(this.colourOf(s.name));
      s.material.linewidth = (on ? HOVER_PX : LINE_PX) * scale;
      s.material.opacity = active !== null && active !== index && active !== DIAL_CENTRE ? DIMMED : 1;
    });
    const lit = active === DIAL_CENTRE || (active === null && this.hovered === DIAL_CENTRE);
    this.dotMaterial.color.copy(this.ink.select);
    this.dotMaterial.size = (lit ? DOT_HOVER_PX : DOT_PX) * scale;
    this.dotMaterial.opacity = active !== null && active < DIAL_CENTRE ? DIMMED : 1;
    this.changed();
  }
}

function segmentDistance(x: number, y: number, a: THREE.Vector2, b: THREE.Vector2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len)) : 0;
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
}
