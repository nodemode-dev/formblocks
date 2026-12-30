import * as THREE from 'three';

const FOV = 40;
const MIN_DISTANCE = 4;
const MAX_DISTANCE = 2e5;
const SLIDE_MS = 200;
const FIT_MARGIN = 1.12;
const FLAT_VIEW = 0.02;
const GROUND_REACH = 5;
const Y = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);

interface Pose {
  target: THREE.Vector3;
  turn: THREE.Quaternion;
  distance: number;
}

export interface CameraPose {
  position: number[];
  target: number[];
  up: number[];
  fov: number;
  orthographic: boolean;
}

const FOV_MIN = 10;
const FOV_MAX = 100;

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1e5);
  readonly target = new THREE.Vector3();
  readonly turn = new THREE.Quaternion();
  distance = 600;
  orthographic = false;
  fov = FOV;
  onChange: () => void = () => undefined;
  /** Set while the view may not be moved by hand; called at each try. */
  blocked: (() => void) | null = null;
  private room = 1;
  private frameShape: number | null = null;
  private deep: THREE.Vector3[] = [];
  private width = 1;
  private height = 1;
  private centre = new THREE.Vector3();
  private radius = 320;
  private slide = 0;
  private goal: Pose | null = null;
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly pitched = new THREE.Quaternion();

  constructor() {
    this.apply();
  }

  size(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.camera.aspect = this.width / this.height;
    this.apply();
  }

  setBounds(box: THREE.Box3): void {
    if (box.isEmpty()) return;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    this.centre.copy(sphere.center);
    this.radius = Math.max(sphere.radius, 20);
    this.apply();
  }

  /** Shows `room` times the lens's height, and fits things to a frame of `shape` inside it; the lens itself stays. */
  setRoom(room: number, shape: number | null): void {
    const next = Math.max(1, room);
    this.frameShape = shape;
    if (next === this.room) return;
    this.room = next;
    this.apply();
  }

  /** Points beside the model that must not be cut off by the camera's near and far planes. */
  keepDeep(points: THREE.Vector3[]): void {
    if (!points.length && !this.deep.length) return;
    this.deep = points;
    this.apply();
  }

  get right(): THREE.Vector3 {
    return new THREE.Vector3(1, 0, 0).applyQuaternion(this.turn);
  }

  get up(): THREE.Vector3 {
    return new THREE.Vector3(0, 1, 0).applyQuaternion(this.turn);
  }

  get forward(): THREE.Vector3 {
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.turn);
  }

  orbit(dx: number, dy: number): void {
    if (this.blocked) { this.blocked(); return; }
    this.stop();
    const speed = (2 * Math.PI) / Math.max(this.height, 400);
    this.q.setFromAxisAngle(Y, -dx * speed);
    this.turn.premultiply(this.q);
    const pitched = this.pitched.copy(this.turn).multiply(this.q.setFromAxisAngle(X, -dy * speed));
    if (this.v.copy(Y).applyQuaternion(pitched).y >= -1e-6) this.turn.copy(pitched);
    this.turn.normalize();
    this.apply();
  }

  pan(dx: number, dy: number): void {
    if (this.blocked) { this.blocked(); return; }
    this.stop();
    const scale = this.unitsPerPixel();
    this.target.addScaledVector(this.v.set(1, 0, 0).applyQuaternion(this.turn), -dx * scale);
    this.target.addScaledVector(this.v.set(0, 1, 0).applyQuaternion(this.turn), dy * scale);
    this.apply();
  }

  zoom(factor: number, towards: THREE.Vector3 | null): void {
    if (this.blocked) { this.blocked(); return; }
    this.stop();
    const next = THREE.MathUtils.clamp(this.distance * factor, MIN_DISTANCE, MAX_DISTANCE);
    const k = next / this.distance;
    if (towards) {
      const forward = this.w.set(0, 0, -1).applyQuaternion(this.turn);
      const along = this.v.copy(towards).sub(this.target).dot(forward);
      const point = this.v.copy(towards).addScaledVector(forward, -along);
      this.target.lerp(point, 1 - k);
    }
    this.distance = next;
    this.apply();
  }

  focusOn(point: THREE.Vector3, animate: boolean): void {
    if (this.blocked) { this.blocked(); return; }
    const position = this.camera.position.clone();
    if (this.orthographic) {
      this.moveTo({ target: point.clone(), turn: this.turn.clone(), distance: this.distance }, animate);
      return;
    }
    const distance = Math.max(position.distanceTo(point), MIN_DISTANCE);
    const m = new THREE.Matrix4().lookAt(position, point, this.up.y >= 0 ? Y : this.up);
    const turn = new THREE.Quaternion().setFromRotationMatrix(m);
    this.moveTo({ target: point.clone(), turn, distance }, animate);
  }

  look(direction: THREE.Vector3, up: THREE.Vector3, box: THREE.Box3, animate: boolean): void {
    const m = new THREE.Matrix4().lookAt(direction.clone().normalize(), new THREE.Vector3(), up);
    const turn = new THREE.Quaternion().setFromRotationMatrix(m);
    this.frame(box, turn, animate);
  }

  frame(box: THREE.Box3, turn: THREE.Quaternion | null, animate: boolean): void {
    const aim = (turn ?? this.goal?.turn ?? this.turn).clone();
    const centre = box.getCenter(new THREE.Vector3());
    const back = aim.clone().invert();
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.fov) / 2);
    const tanH = tanV * (this.frameShape ?? this.camera.aspect);
    let distance = 0;
    const corner = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      corner.sub(centre).applyQuaternion(back);
      distance = Math.max(distance, corner.z + Math.abs(corner.y) / tanV, corner.z + Math.abs(corner.x) / tanH);
    }
    distance = THREE.MathUtils.clamp(distance * FIT_MARGIN, MIN_DISTANCE, MAX_DISTANCE);
    this.moveTo({ target: centre, turn: aim, distance }, animate);
  }

  setOrthographic(on: boolean): void {
    if (on === this.orthographic) return;
    this.orthographic = on;
    this.apply();
  }

  shape(cam: THREE.PerspectiveCamera, distance: number): void {
    if (!this.orthographic) return;
    const h = distance * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const w = h * cam.aspect;
    cam.projectionMatrix.makeOrthographic(-w, w, h, -h, cam.near, cam.far);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  ray(x: number, y: number, out: THREE.Ray): THREE.Ray {
    if (this.orthographic) {
      out.origin.set((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1, -1).unproject(this.camera);
      out.direction.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      return out;
    }
    out.origin.setFromMatrixPosition(this.camera.matrixWorld);
    out.direction.set((x / this.width) * 2 - 1, -(y / this.height) * 2 + 1, 0.5).unproject(this.camera).sub(out.origin).normalize();
    return out;
  }

  project(point: THREE.Vector3): THREE.Vector2 {
    const p = this.v.copy(point).project(this.camera);
    return new THREE.Vector2(((p.x + 1) / 2) * this.width, ((1 - p.y) / 2) * this.height);
  }

  unitsPerPixel(): number {
    return (2 * this.distance * this.room * Math.tan(THREE.MathUtils.degToRad(this.fov) / 2)) / this.height;
  }

  pose(): CameraPose {
    const position = this.v.set(0, 0, this.distance).applyQuaternion(this.turn).add(this.target).toArray();
    return { position, target: this.target.toArray(), up: this.up.toArray(), fov: this.fov, orthographic: this.orthographic };
  }

  place(p: CameraPose, animate: boolean): void {
    const eye = new THREE.Vector3().fromArray(p.position);
    const target = new THREE.Vector3().fromArray(p.target);
    const up = new THREE.Vector3().fromArray(p.up).normalize();
    const distance = THREE.MathUtils.clamp(eye.distanceTo(target), MIN_DISTANCE, MAX_DISTANCE);
    if (![eye.x, eye.y, eye.z, target.x, target.y, target.z, up.x, up.y, up.z].every(Number.isFinite) || up.lengthSq() === 0) return;
    this.fov = THREE.MathUtils.clamp(Number.isFinite(p.fov) ? p.fov : FOV, FOV_MIN, FOV_MAX);
    this.orthographic = p.orthographic;
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, target, up));
    this.moveTo({ target, turn, distance }, animate);
  }

  get moving(): boolean {
    return this.slide !== 0;
  }

  stop(): void {
    if (this.slide) cancelAnimationFrame(this.slide);
    this.slide = 0;
    this.goal = null;
  }

  private moveTo(to: Pose, animate: boolean): void {
    this.stop();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced';
    if (!animate || reduce) {
      this.target.copy(to.target);
      this.turn.copy(to.turn);
      this.distance = to.distance;
      this.apply();
      return;
    }
    const from: Pose = { target: this.target.clone(), turn: this.turn.clone(), distance: this.distance };
    this.goal = to;
    const start = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / SLIDE_MS);
      const e = t * t * (3 - 2 * t);
      this.target.lerpVectors(from.target, to.target, e);
      this.turn.slerpQuaternions(from.turn, to.turn, e);
      this.distance = Math.exp(THREE.MathUtils.lerp(Math.log(from.distance), Math.log(to.distance), e));
      this.apply();
      this.slide = t < 1 ? requestAnimationFrame(step) : 0;
      if (!this.slide) this.goal = null;
    };
    this.slide = requestAnimationFrame(step);
  }

  /** How far in front of the target the ground comes at the lower edge of an orthographic view, so it is not cut there. */
  private floorAhead(): number {
    const down = Math.abs(this.v.set(0, 0, 1).applyQuaternion(this.turn).y);
    const half = this.distance * this.room * Math.tan(THREE.MathUtils.degToRad(this.fov) / 2);
    const along = Math.sqrt(Math.max(0, 1 - down * down));
    const below = Math.abs(this.target.y) / Math.max(down, FLAT_VIEW);
    return Math.min((half * along) / Math.max(down, FLAT_VIEW) + below, this.distance * GROUND_REACH + this.radius * 3);
  }

  private apply(): void {
    const cam = this.camera;
    cam.fov = this.room === 1 ? this.fov : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.fov) / 2) * this.room));
    cam.quaternion.copy(this.turn);
    cam.position.set(0, 0, this.distance).applyQuaternion(this.turn).add(this.target);
    const toCentre = cam.position.distanceTo(this.centre);
    const reach = Math.max(this.radius * 2.5, this.distance * 6);
    cam.near = Math.max(0.5, Math.min(toCentre - this.radius * 1.5, this.distance * 0.5), this.distance * 0.002);
    cam.far = toCentre + reach;
    if (this.orthographic) {
      const spread = this.target.distanceTo(this.centre) + this.radius * 2;
      const back = this.distance + spread * 2 + this.floorAhead();
      cam.position.set(0, 0, back).applyQuaternion(this.turn).add(this.target);
      cam.near = 0.5;
      cam.far = back + spread * 2 + reach;
    }
    for (const p of this.deep) {
      const depth = this.v.copy(p).sub(cam.position).dot(this.w.set(0, 0, -1).applyQuaternion(this.turn));
      cam.near = this.orthographic ? Math.min(cam.near, depth - this.radius * 0.2) : Math.min(cam.near, Math.max(0.5, this.distance * 0.002, depth * 0.6));
      cam.far = Math.max(cam.far, depth * 1.1);
    }
    cam.updateProjectionMatrix();
    this.shape(cam, this.distance);
    cam.updateMatrixWorld(true);
    this.onChange();
  }
}
