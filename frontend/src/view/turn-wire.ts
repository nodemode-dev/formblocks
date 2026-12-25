import * as THREE from 'three';
import type { CameraRig } from './camera';
import type { TurnPhase } from './gestures';
import type { ModelScene } from './model-scene';
import { readInk, type SceneInk } from './tokens';
import { onTouchFeel, watchFinger } from './touch-hub';
import { TurnDial } from './turn-dial';
import { DIAL_CENTRE, DIAL_SHIFT, movePivot, onPivotStep, pickPoint, pivotStep, setDialState, setDialView, showPivotShift, turnPort, type TurnPreview, type TurnSession } from './turn-hub';

export interface DialHost {
  host: HTMLElement;
  canvas: HTMLElement;
  scene: THREE.Scene;
  rig: CameraRig;
  model: ModelScene;
  ink: SceneInk;
  size(): { width: number; height: number };
  invalidate(): void;
}

export interface DialHandle {
  group: THREE.Group;
  ringAt(x: number, y: number): number | null;
  ringAway(x: number, y: number): number;
  held(): boolean;
  roomFor(): number;
  fit(factor: number): void;
  turn(phase: TurnPhase, ring: number, x: number, y: number, free: boolean): boolean;
  dispose(): void;
}

const ON_RING = 'is-on-ring';
const FLAT = 0.3;
const ALONG_EDGE_ON = 0.02;
const UPWARD = new THREE.Vector3(0, 1, 0);
const shifted = new THREE.Vector3();

export function attachDial(h: DialHost): DialHandle {
  const dial = new TurnDial(h.ink, h.invalidate);
  h.scene.add(dial.group);
  const fingerOff = watchFinger(h.canvas);
  const feelOff = onTouchFeel(() => dial.resized());
  const ray = new THREE.Ray();
  const matrix = new THREE.Matrix4();
  const spin = new THREE.Matrix4();
  const back = new THREE.Matrix4();
  const axis = new THREE.Vector3();
  let session: TurnSession | null = null;

  const preview = (t: TurnPreview | null): void => {
    if (!t) {
      h.model.setTurn([], null);
      return;
    }
    const [px = 0, py = 0, pz = 0] = t.point;
    const [ux = 0, uy = 0, uz = 0] = t.up;
    axis.set(t.axis[0] ?? 0, t.axis[1] ?? 0, t.axis[2] ?? 0).normalize();
    spin.makeRotationAxis(axis, THREE.MathUtils.degToRad(t.degrees));
    matrix.makeTranslation(px + ux, py + uy, pz + uz).multiply(spin).multiply(back.makeTranslation(-px, -py, -pz));
    h.model.setTurn(t.ids, matrix);
  };
  setDialView({ show: (spec) => dial.show(spec), state: (s) => dial.setState(s), preview });

  const ringAt = (x: number, y: number): number | null => {
    const { width, height } = h.size();
    return dial.hit(x, y, h.rig.camera, width, height);
  };

  let hoverFrame = 0;
  let hoverAt: { x: number; y: number } | null = null;
  const hoverNow = (): void => {
    hoverFrame = 0;
    const found = hoverAt && !session ? ringAt(hoverAt.x, hoverAt.y) : null;
    dial.hover(found);
    h.canvas.classList.toggle(ON_RING, found !== null);
  };
  const moved = (e: PointerEvent): void => {
    if (e.buttons || !dial.shown) {
      if (!dial.shown && h.canvas.classList.contains(ON_RING)) h.canvas.classList.remove(ON_RING);
      return;
    }
    const r = h.canvas.getBoundingClientRect();
    hoverAt = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (!hoverFrame) hoverFrame = requestAnimationFrame(hoverNow);
  };
  h.canvas.addEventListener('pointermove', moved);

  const themeWatch = new MutationObserver(() => dial.setInk(readInk(h.host)));
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });

  interface Shifting { start: THREE.Vector3; plane: THREE.Plane | null; grab: THREE.Vector3; axis: number | null; along: THREE.Vector3; from: number; x: number; y: number; free: boolean }
  let shifting: Shifting | null = null;
  const alongAxis = (s: Shifting, r: THREE.Ray): number | null => {
    const b = s.along.dot(r.direction);
    const d = 1 - b * b;
    if (d < ALONG_EDGE_ON) return null;
    const w = shifted.copy(s.start).sub(r.origin);
    return (b * r.direction.dot(w) - s.along.dot(w)) / d;
  };
  const shiftPivot = (phase: TurnPhase, x: number, y: number, free: boolean, axis: number | null = null): boolean => {
    if (phase === 'begin') {
      if (!dial.shown || !movePivot(null)) return false;
      h.rig.ray(x, y, ray);
      const start = dial.point.clone();
      const along = axis === null ? null : dial.shiftAxis(axis);
      if (axis !== null) {
        if (!along) return false;
        const s: Shifting = { start, plane: null, grab: new THREE.Vector3(), axis, along: along.clone(), from: 0, x, y, free };
        const from = alongAxis(s, ray);
        if (from === null) return false;
        s.from = from;
        shifting = s;
        setDialState({ active: DIAL_SHIFT + axis });
        return true;
      }
      const normal = Math.abs(ray.direction.y) > FLAT ? UPWARD : new THREE.Vector3(ray.direction.x, 0, ray.direction.z).normalize();
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, start);
      const grab = new THREE.Vector3();
      if (!ray.intersectPlane(plane, grab)) return false;
      shifting = { start, plane, grab: grab.sub(start), axis: null, along: new THREE.Vector3(), from: 0, x, y, free };
      setDialState({ active: DIAL_CENTRE });
      return true;
    }
    const s = shifting;
    if (!s) return false;
    if (phase === 'move') {
      s.x = x;
      s.y = y;
      s.free = free;
      h.rig.ray(x, y, ray);
      const step = pivotStep();
      const across = free ? 1 : step.across;
      const up = free ? 1 : step.up;
      if (s.plane === null) {
        const t = alongAxis(s, ray);
        if (t === null) return true;
        const unit = s.axis === 1 ? up : across;
        const n = Math.round((t - s.from) / unit) * unit + 0;
        dial.moveTo(shifted.copy(s.start).addScaledVector(s.along, n));
        showPivotShift({ point: [dial.point.x, dial.point.y, dial.point.z], axis: s.axis, along: n, step: unit });
      } else if (ray.intersectPlane(s.plane, shifted)) {
        shifted.sub(s.grab);
        const level = s.plane.normal.equals(UPWARD);
        shifted.set(Math.round(shifted.x / across) * across, level ? s.start.y : Math.round(shifted.y / up) * up, Math.round(shifted.z / across) * across);
        dial.moveTo(shifted);
        showPivotShift({ point: [dial.point.x, dial.point.y, dial.point.z], axis: null, along: 0, step: across });
      }
      return true;
    }
    shifting = null;
    setDialState(null);
    if (phase === 'drop' && !dial.point.equals(s.start)) movePivot([dial.point.x, dial.point.y, dial.point.z]);
    else dial.moveTo(s.start);
    return true;
  };

  const stepOff = onPivotStep(() => {
    const s = shifting;
    if (s) shiftPivot('move', s.x, s.y, s.free);
  });

  const turn = (phase: TurnPhase, ring: number, x: number, y: number, free: boolean): boolean => {
    if (ring === DIAL_CENTRE) return shiftPivot(phase, x, y, free);
    if (ring >= DIAL_SHIFT) return shiftPivot(phase, x, y, free, ring - DIAL_SHIFT);
    if (phase === 'point') {
      h.rig.ray(x, y, ray);
      return pickPoint({ origin: [ray.origin.x, ray.origin.y, ray.origin.z], dir: [ray.direction.x, ray.direction.y, ray.direction.z] });
    }
    if (phase === 'begin') {
      if (!dial.shown) return false;
      const { width, height } = h.size();
      dial.begin(ring, x, y, h.rig.ray(x, y, ray), h.rig.camera, width, height);
      session = turnPort()?.begin(ring) ?? null;
      return session !== null;
    }
    const s = session;
    if (!s) return false;
    if (phase === 'move') s.move(dial.angle(x, y, h.rig.ray(x, y, ray)), free);
    else {
      session = null;
      if (phase === 'drop') s.drop();
      else s.cancel();
    }
    return true;
  };

  return {
    group: dial.group,
    ringAt,
    ringAway: (x, y) => dial.ringNear(x, y, h.rig.camera, h.size().width, h.size().height)?.away ?? Infinity,
    held: () => dial.held,
    roomFor: () => dial.roomFor({ camera: h.rig.camera, ...h.size() }),
    fit: (factor) => dial.fit(factor),
    turn,
    dispose() {
      fingerOff();
      feelOff();
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      h.canvas.removeEventListener('pointermove', moved);
      themeWatch.disconnect();
      stepOff();
      setDialView(null);
      dial.dispose();
    },
  };
}
