import * as THREE from 'three';
import { CameraRig, type CameraPose } from './camera';
import type { ViewName } from './doc-types';
import type { Ground } from './ground';
import type { Rig } from './lights';
import type { ModelScene, SceneLook } from './model-scene';
import { aimOf } from './named-views';
import { tileBackdrop } from './backdrop';
import type { SceneLights } from './scene-lights';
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
  manual?: ManualLook | null;
}

export interface ManualLook {
  orthographic?: boolean | null;
  flat?: boolean | null;
  paper?: string | null;
  outline?: string | null;
  offsets?: Record<string, number[]> | null;
  arrows?: Array<{ from: number[]; to: number[] }> | null;
  guides?: Array<{ from: number[]; to: number[] }> | null;
  only?: string[] | null;
  shown?: string[] | null;
  fresh?: string[] | null;
}

interface Shot { camera: THREE.PerspectiveCamera; ortho: boolean; half: number }

export interface PictureHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  rig: CameraRig;
  model: ModelScene;
  ground: Ground;
  lights: Rig;
  scenes?: SceneLights;
  hide: THREE.Object3D[];
  ink(): SceneInk;
  fullBox(): THREE.Box3;
  redraw(): void;
  relight?(): void;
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

function cameraFor(host: PictureHost, spec: PictureSpec, aspect: number): Shot {
  const wanted = spec.manual?.orthographic;
  const shot = (rig: CameraRig, camera: THREE.PerspectiveCamera, distance: number): Shot => {
    const ortho = wanted ?? rig.orthographic;
    return { camera, ortho, half: distance * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) };
  };
  if (spec.pose) {
    const rig = new CameraRig();
    rig.size(aspect * 1000, 1000);
    rig.setBounds(host.model.playReach ?? frameOf(host));
    rig.place(spec.pose, false);
    return shot(rig, rig.camera, rig.distance);
  }
  if (!spec.view || spec.view === 'current') {
    const camera = host.rig.camera.clone();
    camera.fov = host.rig.fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    return shot(host.rig, camera, host.rig.distance);
  }
  const rig = new CameraRig();
  rig.size(aspect * 1000, 1000);
  const box = frameOf(host);
  rig.setBounds(box);
  const aim = aimOf(spec.view);
  rig.look(aim.from, aim.up, box, false);
  return shot(rig, rig.camera, rig.distance);
}

function aimTile(s: Shot, width: number, height: number, x: number, y: number, tw: number, th: number): void {
  const camera = s.camera;
  if (!s.ortho) {
    camera.setViewOffset(width, height, x, y, tw, th);
    camera.updateProjectionMatrix();
    return;
  }
  const h = s.half;
  const w = h * camera.aspect;
  const left = -w + (2 * w * x) / width;
  const top = h - (2 * h * y) / height;
  camera.projectionMatrix.makeOrthographic(left, left + (2 * w * tw) / width, top, top - (2 * h * th) / height, camera.near, camera.far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

function toPixel(s: Shot, width: number, height: number, p: number[]): [number, number] {
  aimTile(s, width, height, 0, 0, width, height);
  const v = new THREE.Vector3(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0).project(s.camera);
  return [((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height];
}

function ring(mask: Uint8ClampedArray, width: number, height: number, radius: number): Uint8Array {
  const inside = new Uint8Array(width * height);
  for (let i = 0; i < inside.length; i++) inside[i] = (mask[i * 4 + 3] ?? 0) > 24 ? 1 : 0;
  const across = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    let last = -radius - 1;
    for (let x = 0; x < width; x++) { if (inside[y * width + x]) last = x; across[y * width + x] = x - last <= radius ? 1 : 0; }
    last = width + radius + 1;
    for (let x = width - 1; x >= 0; x--) { if (inside[y * width + x]) last = x; if (last - x <= radius) across[y * width + x] = 1; }
  }
  const grown = new Uint8Array(width * height);
  for (let x = 0; x < width; x++) {
    let last = -radius - 1;
    for (let y = 0; y < height; y++) { if (across[y * width + x]) last = y; grown[y * width + x] = y - last <= radius ? 1 : 0; }
    last = height + radius + 1;
    for (let y = height - 1; y >= 0; y--) { if (across[y * width + x]) last = y; if (last - y <= radius) grown[y * width + x] = 1; }
  }
  for (let i = 0; i < grown.length; i++) if (inside[i]) grown[i] = 0;
  return grown;
}

function lookFor(host: PictureHost, spec: PictureSpec, before: SceneLook, background: THREE.Color | null): SceneLook {
  const fade = spec.fade ?? before.fade;
  const paper = spec.manual?.paper;
  const fadeInk = paper ? new THREE.Color(paper) : background ?? host.ink().background;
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

function arrow(context: CanvasRenderingContext2D, from: [number, number], to: [number, number], colour: string, width: number): void {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  if (length < width * 4) return;
  const ux = dx / length;
  const uy = dy / length;
  const head = Math.min(length * 0.45, width * 5);
  context.save();
  context.strokeStyle = colour;
  context.fillStyle = colour;
  context.lineWidth = width;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(from[0], from[1]);
  context.lineTo(to[0] - ux * head * 0.8, to[1] - uy * head * 0.8);
  context.stroke();
  context.beginPath();
  context.moveTo(to[0], to[1]);
  context.lineTo(to[0] - ux * head - uy * head * 0.5, to[1] - uy * head + ux * head * 0.5);
  context.lineTo(to[0] - ux * head + uy * head * 0.5, to[1] - uy * head - ux * head * 0.5);
  context.closePath();
  context.fill();
  context.restore();
}

function guide(context: CanvasRenderingContext2D, from: [number, number], to: [number, number], colour: string, width: number): void {
  context.save();
  context.strokeStyle = colour;
  context.lineWidth = width;
  context.lineCap = 'round';
  context.setLineDash([width * 3, width * 2.5]);
  context.beginPath();
  context.moveTo(from[0], from[1]);
  context.lineTo(to[0], to[1]);
  context.stroke();
  context.restore();
}

function encode(pixels: Uint8ClampedArray<ArrayBuffer>, width: number, height: number, over?: (context: CanvasRenderingContext2D) => void): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new PictureError('This window cannot make a 2D canvas to write the PNG.'));
  context.putImageData(new ImageData(pixels, width, height), 0, 0);
  over?.(context);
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

  const look = spec.manual ?? null;
  try {
    model.showLines(true);
    model.setLook(lookFor(host, spec, before, background));
    const offsets = Object.entries(look?.offsets ?? {});
    const shifts = new Map(offsets.map(([id, v]) => [id, new THREE.Vector3(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0)]));
    model.setShift(shifts, look?.only?.length ? new Set(look.only) : null);
    if (look?.flat) lights.preset('flat');
    await model.ready();
    const shot = cameraFor(host, spec, width / height);
    const camera = shot.camera;
    const focus = spec.pose ? new THREE.Vector3().fromArray(spec.pose.target) : spec.view && spec.view !== 'current' ? frameOf(host).getCenter(new THREE.Vector3()) : host.rig.target;
    scene.background = background ? background.clone() : null;
    renderer.setClearColor(background ?? 0x000000, background ? 1 : 0);
    ground.mesh.visible = spec.ground;
    for (const o of host.hide) o.visible = false;
    ground.follow(focus, camera, camera.position.distanceTo(focus));
    lights.aim(camera, focus);
    if (look?.shown) {
      model.setShift(shifts, new Set(look.shown));
      await model.ready();
    }

    const tile = new Uint8Array(target.width * target.height * 4);
    const pass = (): Uint8ClampedArray<ArrayBuffer> => {
      const out = new Uint8ClampedArray(width * height * 4);
      for (let y = 0; y < height; y += target.height) {
        for (let x = 0; x < width; x += target.width) {
          const tw = Math.min(target.width, width - x);
          const th = Math.min(target.height, height - y);
          aimTile(shot, width, height, x, y, tw, th);
          tileBackdrop(scene.background, { width, height, x, y, w: tw, h: th });
          target.viewport.set(0, 0, tw, th);
          target.scissor.set(0, 0, tw, th);
          renderer.setRenderTarget(target);
          renderer.render(scene, camera);
          renderer.readRenderTargetPixels(target, 0, 0, tw, th, tile);
          for (let r = 0; r < th; r++) {
            const from = r * tw * 4;
            const to = ((y + th - 1 - r) * width + x) * 4;
            out.set(tile.subarray(from, from + tw * 4), to);
          }
        }
      }
      return out;
    };
    const lit = host.scenes?.forPicture(model.visibleBox(), { manual: look !== null, ground: spec.ground, background: spec.background });
    let pixels: Uint8ClampedArray<ArrayBuffer>;
    try { pixels = pass(); } finally { lit?.(); }
    if (transparent) unpremultiply(pixels);
    const ink = new THREE.Color(look?.outline ?? '#e3000b');
    const fresh = look?.fresh ?? (typeof spec.step === 'number' ? model.picksOfStep(spec.step) : []);
    if (look?.outline) {
      if (fresh.length) {
        model.setShift(shifts, new Set(fresh));
        model.showLines(false);
        scene.background = null;
        renderer.setClearColor(0x000000, 0);
        ground.mesh.visible = false;
        await model.ready();
        const edge = ring(pass(), width, height, Math.max(2, Math.round(width / 450)));
        const hex = ink.getHex();
        for (let i = 0; i < edge.length; i++) {
          if (!edge[i]) continue;
          pixels[i * 4] = (hex >> 16) & 255;
          pixels[i * 4 + 1] = (hex >> 8) & 255;
          pixels[i * 4 + 2] = hex & 255;
          pixels[i * 4 + 3] = 255;
        }
      }
    }
    const arrows = look?.arrows ?? [];
    const guides = look?.guides ?? [];
    const over = arrows.length || guides.length ? (context: CanvasRenderingContext2D): void => {
      for (const g of guides) guide(context, toPixel(shot, width, height, g.from), toPixel(shot, width, height, g.to), `#${ink.getHexString()}`, Math.max(1.5, width / 700));
      for (const a of arrows) arrow(context, toPixel(shot, width, height, a.from), toPixel(shot, width, height, a.to), `#${ink.getHexString()}`, Math.max(3, width / 300));
    } : undefined;
    return await encode(pixels, width, height, over);
  } finally {
    model.setShift(null, null);
    host.relight?.();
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
