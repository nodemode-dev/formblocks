import * as THREE from 'three';
import { CameraRig, type CameraPose } from './camera';
import type { ViewName } from './doc-types';
import type { Ground } from './ground';
import type { Rig } from './lights';
import type { ModelScene, SceneLook } from './model-scene';
import { aimOf } from './named-views';
import type { SceneInk } from './tokens';

export const SIDE_MIN = 16;
export const SIDE_MAX = 8192;
const TILE = 2048;
const SAMPLES = 4;

export type PictureBackground = 'scene' | 'white' | 'transparent';

export interface PictureSpec {
  width: number;
  height: number;
  background: PictureBackground;
  ground: boolean;
  step: number | 'all' | 'shown';
  fade?: boolean | null;
  alone?: boolean | null;
  see?: string[] | null;
  view?: ViewName | 'current';
  pose?: CameraPose | null;
}

export interface PictureHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  rig: CameraRig;
  model: ModelScene;
  ground: Ground;
  lights: Rig;
  hide: THREE.Object3D[];
  ink(): SceneInk;
  fullBox(): THREE.Box3;
  redraw(): void;
}

export class PictureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PictureError';
  }
}

const WHITE = new THREE.Color(1, 1, 1);

function checkSide(value: number, name: string): number {
  if (!Number.isInteger(value) || value < SIDE_MIN || value > SIDE_MAX) throw new PictureError(`The ${name} is ${SIDE_MIN} to ${SIDE_MAX} pixels, not ${value}.`);
  return value;
}

const EMPTY_PLATE = new THREE.Box3(new THREE.Vector3(-320, 0, -320), new THREE.Vector3(320, 8, 320));

function frameOf(host: PictureHost): THREE.Box3 {
  const box = host.fullBox();
  return box.isEmpty() ? EMPTY_PLATE.clone() : box;
}

function cameraFor(host: PictureHost, spec: PictureSpec, aspect: number): THREE.PerspectiveCamera {
  if (spec.pose) {
    const rig = new CameraRig();
    rig.size(aspect * 1000, 1000);
    rig.setBounds(frameOf(host));
    rig.place(spec.pose, false);
    return rig.camera;
  }
  if (!spec.view || spec.view === 'current') {
    const camera = host.rig.camera.clone();
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    host.rig.shape(camera, host.rig.distance);
    return camera;
  }
  const rig = new CameraRig();
  rig.size(aspect * 1000, 1000);
  const box = frameOf(host);
  rig.setBounds(box);
  const aim = aimOf(spec.view);
  rig.look(aim.from, aim.up, box, false);
  return rig.camera;
}

function lookFor(host: PictureHost, spec: PictureSpec, before: SceneLook, background: THREE.Color | null): SceneLook {
  const fade = spec.fade ?? before.fade;
  const fadeInk = background ?? host.ink().background;
  const extra = { alone: spec.alone ?? before.alone ?? false, see: spec.see ?? [] };
  if (spec.step === 'all') return { step: null, lastStep: null, fade, plain: true, fadeInk, ...extra };
  if (spec.step === 'shown') return { ...before, fade, plain: true, fadeInk, ...extra };
  return { step: spec.step, lastStep: null, fade, plain: true, fadeInk, ...extra };
}

function unpremultiply(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 0;
    if (a === 0 || a === 255) continue;
    const k = 255 / a;
    data[i] = Math.min(255, Math.round((data[i] ?? 0) * k));
    data[i + 1] = Math.min(255, Math.round((data[i + 1] ?? 0) * k));
    data[i + 2] = Math.min(255, Math.round((data[i + 2] ?? 0) * k));
  }
}

function encode(pixels: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new PictureError('This window cannot make a 2D canvas to write the PNG.'));
  context.putImageData(new ImageData(pixels, width, height), 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      canvas.width = canvas.height = 0;
      if (blob) resolve(blob);
      else reject(new PictureError('The window could not write the PNG; the picture may be too large for this computer.'));
    }, 'image/png');
  });
}

let queue: Promise<unknown> = Promise.resolve();

export function drawPicture(host: PictureHost, spec: PictureSpec): Promise<Blob> {
  const job = queue.then(() => render(host, spec));
  queue = job.catch(() => undefined);
  return job;
}

async function render(host: PictureHost, spec: PictureSpec): Promise<Blob> {
  const width = checkSide(spec.width, 'width');
  const height = checkSide(spec.height, 'height');
  const { renderer, scene, model, ground, lights } = host;
  const transparent = spec.background === 'transparent';
  const background = spec.background === 'white' ? WHITE : transparent ? null : host.ink().background;

  const before = model.look();
  const linesShown = model.linesShown;
  const sceneBackground = scene.background;
  const groundShown = ground.mesh.visible;
  const hidden = host.hide.map((o) => o.visible);
  const clearColour = renderer.getClearColor(new THREE.Color());
  const clearAlpha = renderer.getClearAlpha();
  const target = new THREE.WebGLRenderTarget(Math.min(width, TILE), Math.min(height, TILE), { samples: SAMPLES, colorSpace: THREE.SRGBColorSpace });

  try {
    model.showLines(true);
    model.setLook(lookFor(host, spec, before, background));
    await model.ready();
    const camera = cameraFor(host, spec, width / height);
    const focus = spec.pose ? new THREE.Vector3().fromArray(spec.pose.target) : spec.view && spec.view !== 'current' ? frameOf(host).getCenter(new THREE.Vector3()) : host.rig.target;
    scene.background = background ? background.clone() : null;
    renderer.setClearColor(background ?? 0x000000, background ? 1 : 0);
    ground.mesh.visible = spec.ground;
    for (const o of host.hide) o.visible = false;
    ground.follow(focus, camera, camera.position.distanceTo(focus));
    lights.aim(camera, focus);

    const pixels = new Uint8ClampedArray(width * height * 4);
    const tile = new Uint8Array(target.width * target.height * 4);
    for (let y = 0; y < height; y += target.height) {
      for (let x = 0; x < width; x += target.width) {
        const tw = Math.min(target.width, width - x);
        const th = Math.min(target.height, height - y);
        camera.setViewOffset(width, height, x, y, tw, th);
        camera.updateProjectionMatrix();
        target.viewport.set(0, 0, tw, th);
        target.scissor.set(0, 0, tw, th);
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.readRenderTargetPixels(target, 0, 0, tw, th, tile);
        for (let r = 0; r < th; r++) {
          const from = r * tw * 4;
          const to = ((y + th - 1 - r) * width + x) * 4;
          pixels.set(tile.subarray(from, from + tw * 4), to);
        }
      }
    }
    if (transparent) unpremultiply(pixels);
    return await encode(pixels, width, height);
  } finally {
    renderer.setRenderTarget(null);
    target.dispose();
    renderer.setClearColor(clearColour, clearAlpha);
    scene.background = sceneBackground;
    ground.mesh.visible = groundShown;
    host.hide.forEach((o, i) => { o.visible = hidden[i] ?? true; });
    model.setLook(before);
    model.showLines(linesShown);
    host.redraw();
  }
}
