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
import { penNow, setPen, setPenScale } from './wide-lines';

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
  within?: string | null;
  dim?: string[] | null;
  frame?: ManualFrame | null;
  ink?: string | null;
  halo?: string | null;
  line?: number | null;
  unit?: number | null;
  /** How thick every part's edge lines are, in points; the thin line when left out. */
  edges?: number | null;
  /** Whether parts show the materials they are made of; off, every part has its own colour. */
  materials?: boolean | null;
  /** Parts outlined by hand, each group in its own colour or the style's. */
  marks?: Array<{ parts: string[]; colour: string | null }> | null;
}

export interface ManualFrame {
  position: number[];
  target: number[];
  up: number[];
  reach: number;
  rect: number[];
  near: number;
  far: number;
  orthographic: boolean;
}

interface Shot { camera: THREE.PerspectiveCamera; ortho: boolean; half: number; rect?: number[]; reach?: number }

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

function framed(frame: ManualFrame, aspect: number): Shot {
  const camera = new THREE.PerspectiveCamera(40, aspect, frame.near, frame.far);
  camera.position.fromArray(frame.position);
  camera.up.fromArray(frame.up);
  camera.lookAt(new THREE.Vector3().fromArray(frame.target));
  camera.updateMatrixWorld(true);
  return { camera, ortho: frame.orthographic, half: ((frame.rect[3] ?? 1) - (frame.rect[1] ?? 0)) / 2, rect: frame.rect, reach: frame.reach };
}

function cameraFor(host: PictureHost, spec: PictureSpec, aspect: number): Shot {
  if (spec.manual?.frame) return framed(spec.manual.frame, aspect);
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
  if (s.rect) {
    const [x0 = -1, y0 = -1, x1 = 1, y1 = 1] = s.rect;
    const k = s.ortho ? 1 : camera.near / (s.reach ?? 1);
    const a = (x0 + ((x1 - x0) * x) / width) * k;
    const b = (y1 - ((y1 - y0) * y) / height) * k;
    const right = a + (((x1 - x0) * tw) / width) * k;
    const bottom = b - (((y1 - y0) * th) / height) * k;
    if (s.ortho) camera.projectionMatrix.makeOrthographic(a, right, b, bottom, camera.near, camera.far);
    else camera.projectionMatrix.makePerspective(a, right, b, bottom, camera.near, camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    return;
  }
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

const HALF = 128;

function away(mask: Uint8ClampedArray, width: number, height: number, reach: number): Float32Array {
  const none = reach + 2;
  const across = new Float32Array(width * height).fill(none);
  for (let y = 0; y < height; y++) {
    let last = -none * 2;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if ((mask[(row + x) * 4 + 3] ?? 0) >= HALF) last = x;
      across[row + x] = Math.min(none, x - last);
    }
    last = width + none * 2;
    for (let x = width - 1; x >= 0; x--) {
      if ((mask[(row + x) * 4 + 3] ?? 0) >= HALF) last = x;
      if (last - x < (across[row + x] ?? none)) across[row + x] = last - x;
    }
  }
  const out = new Float32Array(width * height).fill(none);
  const deep = Math.ceil(reach) + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let dy = -deep; dy <= deep; dy++) {
      const other = y + dy;
      if (other < 0 || other >= height) continue;
      const from = other * width;
      const up = dy * dy;
      for (let x = 0; x < width; x++) {
        const side = across[from + x] ?? none;
        if (side >= none) continue;
        const far = up + side * side;
        const old = out[row + x] ?? none;
        if (far < old * old) out[row + x] = Math.sqrt(far);
      }
    }
  }
  return out;
}

function blend(pixels: Uint8ClampedArray, at: number, colour: THREE.Color, amount: number): void {
  if (amount <= 0) return;
  const k = Math.min(1, amount);
  const hex = colour.getHex();
  const under = (pixels[at + 3] ?? 0) / 255;
  const over = k + under * (1 - k);
  for (let c = 0; c < 3; c++) {
    const mine = (hex >> (16 - c * 8)) & 255;
    pixels[at + c] = Math.round((mine * k + (pixels[at + c] ?? 0) * under * (1 - k)) / over);
  }
  pixels[at + 3] = Math.round(over * 255);
}

function trace(pixels: Uint8ClampedArray, mask: Uint8ClampedArray, width: number, height: number, ink: THREE.Color, halo: THREE.Color | null, line: number): void {
  const pale = halo ? Math.max(1, line * 0.6) : 0;
  const start = pale * 0.7;
  const reach = start + line + pale + 1;
  const far = away(mask, width, height, reach);
  for (let i = 0; i < far.length; i++) {
    const d = (far[i] ?? reach) - 0.5;
    if (d >= reach || d < 0) continue;
    if (halo) blend(pixels, i * 4, halo, Math.min(1, start + line + pale - d + 0.5));
    blend(pixels, i * 4, ink, Math.min(1, start + line - d + 0.5, d - start + 0.5 + (halo ? 0 : 1)));
  }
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

function arrow(context: CanvasRenderingContext2D, from: [number, number], to: [number, number], colour: string, width: number, around: string | null = null): void {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  if (length < width * 4) return;
  const ux = dx / length;
  const uy = dy / length;
  const head = Math.min(length * 0.45, width * 5);
  const paint = (ink: string, extra: number): void => {
    context.strokeStyle = ink;
    context.fillStyle = ink;
    context.lineWidth = width + extra;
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
    if (!extra) return;
    context.lineWidth = extra;
    context.stroke();
  };
  context.save();
  context.lineCap = 'round';
  context.lineJoin = 'round';
  if (around) paint(around, width * 1.1);
  paint(colour, 0);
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
  if (!spec.manual || spec.manual.materials) await host.scenes?.ready();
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
  const penBefore = penNow();
  const wideBefore = model.wideLines;
  try {
    model.showLines(true);
    const printed = look ? (look.edges ?? 0) * (look.unit ?? 0) : 0;
    setPen(look ? 1 : penBefore);
    setPenScale(look ? printed : Math.max(1, height / Math.max(1, renderer.domElement.clientHeight)));
    model.setWideLines(look ? printed > 1 : wideBefore);
    model.setLook(lookFor(host, spec, before, background));
    const offsets = Object.entries(look?.offsets ?? {});
    const shifts = new Map(offsets.map(([id, v]) => [id, new THREE.Vector3(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0)]));
    const within = look?.within ?? null;
    const dim = look?.dim?.length ? new Set(look.dim) : null;
    model.setShift(shifts, look?.only?.length ? new Set(look.only) : null, within, dim);
    if (look?.flat) lights.preset('flat');
    await model.ready();
    const shot = cameraFor(host, spec, width / height);
    const camera = shot.camera;
    const focus = look?.frame ? new THREE.Vector3().fromArray(look.frame.target) : spec.pose ? new THREE.Vector3().fromArray(spec.pose.target) : spec.view && spec.view !== 'current' ? frameOf(host).getCenter(new THREE.Vector3()) : host.rig.target;
    scene.background = background ? background.clone() : null;
    renderer.setClearColor(background ?? 0x000000, background ? 1 : 0);
    ground.mesh.visible = spec.ground;
    for (const o of host.hide) o.visible = false;
    ground.follow(focus, camera, camera.position.distanceTo(focus));
    lights.aim(camera, focus);
    if (look?.shown) {
      model.setShift(shifts, new Set(look.shown), within, dim);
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
          const unmirror = host.scenes?.mirror(camera, { x: 0, y: 0, w: tw, h: th });
          renderer.setRenderTarget(target);
          renderer.render(scene, camera);
          unmirror?.();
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
    camera.userData.half = shot.half;
    const lit = host.scenes?.forPicture(model.visibleBox(), { manual: look !== null, worn: look === null || look.materials === true, ground: spec.ground, background: spec.background });
    lights.aim(camera, focus);
    let pixels: Uint8ClampedArray<ArrayBuffer>;
    try { pixels = pass(); } finally { lit?.(); }
    if (transparent) unpremultiply(pixels);
    const ink = new THREE.Color(look?.outline ?? look?.ink ?? '#e3000b');
    const halo = look?.halo ? new THREE.Color(look.halo) : null;
    const unit = look?.unit ?? 0;
    const thick = unit ? Math.max(1.2, (look?.line ?? 1.6) * unit) : Math.max(2, Math.round(width / 450));
    const fresh = look?.fresh ?? (typeof spec.step === 'number' ? model.picksOfStep(spec.step) : []);
    if (look?.outline) {
      if (fresh.length) {
        model.setShift(shifts, new Set(fresh), within);
        model.showLines(false);
        scene.background = null;
        renderer.setClearColor(0x000000, 0);
        ground.mesh.visible = false;
        await model.ready();
        trace(pixels, pass(), width, height, ink, halo, thick);
      }
    }
    for (const mark of look?.marks ?? []) {
      model.setShift(shifts, new Set(mark.parts), within);
      model.showLines(false);
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      ground.mesh.visible = false;
      await model.ready();
      trace(pixels, pass(), width, height, mark.colour ? new THREE.Color(mark.colour) : ink, halo, thick * 1.35);
    }
    const arrows = look?.arrows ?? [];
    const guides = look?.guides ?? [];
    const over = arrows.length || guides.length ? (context: CanvasRenderingContext2D): void => {
      const colour = `#${ink.getHexString()}`;
      const around = halo ? `#${halo.getHexString()}` : null;
      const dash = unit ? Math.max(1, unit * 0.9) : Math.max(1.5, width / 700);
      const shaft = unit ? Math.max(1.5, unit * 2) : Math.max(3, width / 300);
      for (const g of guides) guide(context, toPixel(shot, width, height, g.from), toPixel(shot, width, height, g.to), colour, dash);
      for (const a of arrows) arrow(context, toPixel(shot, width, height, a.from), toPixel(shot, width, height, a.to), colour, shaft, around);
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
    model.setWideLines(wideBefore);
    setPen(penBefore);
    host.redraw();
  }
}
