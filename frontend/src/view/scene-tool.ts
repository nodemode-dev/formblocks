import * as THREE from 'three';
import type { CameraRig } from './camera';
import type { Ground } from './ground';
import type { Rig } from './lights';
import type { ModelScene } from './model-scene';
import type { SceneInk } from './tokens';

export interface ToolHost {
  renderer: THREE.WebGLRenderer;
  /** The scene the model is drawn in. */
  scene: THREE.Scene;
  host: HTMLElement;
  canvas: HTMLElement;
  rig: CameraRig;
  model: ModelScene;
  lights: Rig;
  ground: Ground;
  ink(): SceneInk;
  /** The size of the pane the person works in, and of the whole drawing area. */
  size(): { width: number; height: number };
  whole(): { width: number; height: number };
  /** The model's box, or that of an empty plate. */
  box(): THREE.Box3;
  /** What of the model's scene is drawn for the person only: left out of a camera's own picture. */
  aids(): THREE.Object3D[];
  invalidate(): void;
  /** As `invalidate`, when what the tool draws reaches further or less far than before. */
  touched(): void;
}

/** Something drawn over the 3D view and worked by hand in it. What a tool draws is in a scene of its own, so no picture,
 *  render or thumbnail can hold it. */
export interface SceneTool {
  overlay: THREE.Scene;
  shown(): boolean;
  /** True while the tool has the view: a plain drag turns the camera, and the parts' own handles rest. */
  leads(): boolean;
  /** Before the overlay is drawn in a pane of this size, to keep marks at one size on the screen. */
  fit(camera: THREE.PerspectiveCamera, width: number, height: number, live: boolean): void;
  /** Grows the box the view's near and far limits are fitted to, so that nothing of the tool is cut off. */
  reach?(box: THREE.Box3): void;
  hit(x: number, y: number): boolean;
  hover(x: number, y: number): void;
  leave(): void;
  begin(x: number, y: number): boolean;
  move(x: number, y: number): void;
  drop(): void;
  cancel(): void;
  tap(x: number, y: number): void;
  /** Once a frame, before anything is drawn, and after all panes are. */
  before?(): void;
  after?(): void;
  ink(ink: SceneInk): void;
  dispose(): void;
}

export const TOOL_HANDLE = 100;

export class SceneTools {
  private readonly tools: SceneTool[] = [];
  private held: SceneTool | null = null;

  add(tool: SceneTool): void { this.tools.push(tool); }

  leads(): boolean { return this.tools.some((t) => t.leads()); }

  reach(box: THREE.Box3): THREE.Box3 {
    const out = box.clone();
    for (const t of this.tools) if (t.shown()) t.reach?.(out);
    return out;
  }

  before(): void { for (const t of this.tools) t.before?.(); }

  after(): void { for (const t of this.tools) t.after?.(); }

  draw(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, width: number, height: number, live: boolean, keepDepth: boolean): void {
    const auto = renderer.autoClear;
    for (const t of this.tools) {
      if (!t.shown()) continue;
      t.fit(camera, width, height, live);
      renderer.autoClear = false;
      if (!keepDepth) renderer.clearDepth();
      renderer.render(t.overlay, camera);
    }
    renderer.autoClear = auto;
  }

  hit(x: number, y: number): boolean { return this.find(x, y) !== null; }

  hover(x: number, y: number): void { for (const t of this.tools) if (t.shown()) t.hover(x, y); }

  leave(): void { for (const t of this.tools) t.leave(); }

  handle(phase: 'begin' | 'move' | 'drop' | 'cancel' | 'tap', x: number, y: number): boolean {
    if (phase === 'tap') {
      const t = this.find(x, y);
      t?.tap(x, y);
      return t !== null;
    }
    if (phase === 'begin') {
      const t = this.find(x, y);
      this.held = t?.begin(x, y) ? t : null;
      return this.held !== null;
    }
    const t = this.held;
    if (phase === 'move') t?.move(x, y);
    else {
      this.held = null;
      if (phase === 'drop') t?.drop();
      else t?.cancel();
    }
    return true;
  }

  ink(ink: SceneInk): void { for (const t of this.tools) t.ink(ink); }

  dispose(): void { for (const t of this.tools) t.dispose(); }

  private find(x: number, y: number): SceneTool | null {
    return this.tools.find((t) => t.shown() && t.hit(x, y)) ?? null;
  }
}

/** Scene units a pixel covers at a point, in the pane's height; 0 behind the camera. */
export function unitsAt(point: THREE.Vector3, camera: THREE.Camera, height: number): number {
  const p = camera.projectionMatrix.elements;
  const flat = p[15] === 1;
  const depth = flat ? 1 : -depthOf(point, camera);
  return depth > 0 ? (2 * depth) / ((p[5] ?? 1) * height) : 0;
}

const seen = new THREE.Vector3();
const depthOf = (point: THREE.Vector3, camera: THREE.Camera): number => seen.copy(point).applyMatrix4(camera.matrixWorldInverse).z;
