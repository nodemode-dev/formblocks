import * as THREE from 'three';
import type { CameraRig } from './camera';
import type { TurnPhase } from './gestures';
import type { ModelScene } from './model-scene';
import { readInk, type SceneInk } from './tokens';
import { TurnDial } from './turn-dial';
import { pickPoint, setDialView, turnPort, type TurnPreview, type TurnSession } from './turn-hub';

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
  turn(phase: TurnPhase, ring: number, x: number, y: number, free: boolean): boolean;
  dispose(): void;
}

const ON_RING = 'is-on-ring';

export function attachDial(h: DialHost): DialHandle {
  const dial = new TurnDial(h.ink, h.invalidate);
  h.scene.add(dial.group);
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

  const turn = (phase: TurnPhase, ring: number, x: number, y: number, free: boolean): boolean => {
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
    turn,
    dispose() {
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      h.canvas.removeEventListener('pointermove', moved);
      themeWatch.disconnect();
      setDialView(null);
      dial.dispose();
    },
  };
}
