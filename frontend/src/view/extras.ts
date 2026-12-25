import * as THREE from 'three';
import type { ColourTable } from './colours';
import type { SceneStats } from './model-scene';
import { pathTrace, type TraceProgress, type TraceSpec } from './path-trace';
import { drawPicture, type PictureHost, type PictureSpec } from './picture';
import { Player, type PlayOptions, type PlaySource } from './player';
import { sceneSettled } from './scene-link';

export interface PlayFrameSpec extends PictureSpec {
  /** `key` names a plan maker, so that the frames of one video share one plan. */
  play: { kind: PlaySource; at: number; key?: string } & PlayOptions;
}

export interface ViewStats extends SceneStats {
  calls: number;
  drawnTriangles: number;
  lines: number;
  reach: number;
}

export interface ExtrasHost extends PictureHost {
  table: ColourTable;
  smooth(): boolean;
  size(): { width: number; height: number };
  frame(box: THREE.Box3): void;
}

export interface ViewExtras {
  picture(spec: PictureSpec): Promise<Blob>;
  playFrame(spec: PlayFrameSpec): Promise<Blob>;
  render(spec: TraceSpec, progress: (p: TraceProgress) => void, signal?: AbortSignal): Promise<Blob>;
  player: Player;
  size(): { width: number; height: number };
  setFade(on: boolean): void;
  setLastStep(step: number | null): void;
  fitTo(ids: string[]): boolean;
  screenOf(ids: string[]): { x: number; y: number } | null;
  zoom(factor: number): void;
  orthographic(): boolean;
  setOrthographic(on: boolean): void;
  stats(): ViewStats;
  ready(): Promise<void>;
}

const corner = new THREE.Vector3();

function reach(box: THREE.Box3, camera: THREE.Camera): number {
  if (box.isEmpty()) return 0;
  let most = 0;
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
    most = Math.max(most, Math.abs(corner.x), Math.abs(corner.y), corner.z > 1 ? Infinity : 0);
  }
  return most;
}

let current: ViewExtras | null = null;
const waiting = new Set<(x: ViewExtras) => void>();

export function viewExtras(): ViewExtras | null {
  return current;
}

export function whenExtras(fn: (x: ViewExtras) => void): void {
  if (current) fn(current);
  else waiting.add(fn);
}

export function bindExtras(host: ExtrasHost): ViewExtras {
  const player = new Player(host);
  const extras: ViewExtras = {
    picture: (spec) => sceneSettled().then(() => drawPicture(host, spec)),
    render: (spec, progress, signal) => sceneSettled().then(() => pathTrace(host, spec, progress, signal)),
    player,
    playFrame(spec) {
      const view = spec.view ?? 'current';
      const pose = player.framePose(spec.play.kind, spec.play.at, spec.pose ?? view, spec.width / spec.height, spec.play, spec.background !== 'scene');
      return drawPicture(host, { ...spec, step: 'all', pose: pose ?? spec.pose ?? null }).finally(() => player.afterFrame());
    },
    size: () => host.size(),
    setFade(on) {
      host.model.setFade(on);
      host.redraw();
    },
    setLastStep(step) {
      host.model.setLastStep(step);
      host.redraw();
    },
    fitTo(ids) {
      const box = host.model.visibleBox(new Set(ids));
      if (box.isEmpty()) return false;
      host.frame(box);
      return true;
    },
    screenOf(ids) {
      const box = host.model.visibleBox(new Set(ids));
      if (box.isEmpty()) return null;
      const at = box.getCenter(corner).project(host.rig.camera);
      if (at.z > 1) return null;
      const { width, height } = host.size();
      return { x: Math.min(width, Math.max(0, ((at.x + 1) / 2) * width)), y: Math.min(height, Math.max(0, ((1 - at.y) / 2) * height)) };
    },
    zoom(factor) {
      host.rig.zoom(factor, null);
    },
    orthographic: () => host.rig.orthographic,
    setOrthographic(on) {
      host.rig.setOrthographic(on);
    },
    stats() {
      const info = host.renderer.info.render;
      return { ...host.model.stats(), calls: info.calls, drawnTriangles: info.triangles, lines: info.lines, reach: reach(host.model.visibleBox(), host.rig.camera) };
    },
    ready: () => host.model.ready(),
  };
  current = extras;
  for (const fn of waiting) fn(extras);
  waiting.clear();
  return extras;
}
