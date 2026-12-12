import * as THREE from 'three';
import type { PointerRay } from './doc-types';
import type { SceneInk } from './tokens';

export interface JoinMarksSpec {
  free: number[][];
  taken: number[][];
  near: number[] | null;
  chosen: number[] | null;
}

export interface JoinPort {
  active(): boolean;
  peeking(): boolean;
  hover(ray: PointerRay): void;
  click(ray: PointerRay): void;
  leave(): void;
}

const MOST = 512;
const FREE_PX = 11;
const TAKEN_PX = 8;
const NEAR_PX = 15;
const CHOSEN_PX = 15;
const TAKEN_OPACITY = 0.45;

let port: JoinPort | null = null;
let view: ((spec: JoinMarksSpec | null) => void) | null = null;
let shown: JoinMarksSpec | null = null;

export function setJoinPort(next: JoinPort | null): void {
  port = next;
}

export function joinPort(): JoinPort | null {
  return port?.active() ? port : null;
}

export function ringPort(): JoinPort | null {
  return port && (port.active() || port.peeking()) ? port : null;
}

export function showJoinMarks(spec: JoinMarksSpec | null): void {
  shown = spec;
  view?.(spec);
}

function ringTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) {
    g.strokeStyle = '#ffffff';
    g.lineWidth = 12;
    g.beginPath();
    g.arc(size / 2, size / 2, size / 2 - 8, 0, Math.PI * 2);
    g.stroke();
  }
  return new THREE.CanvasTexture(canvas);
}

class Layer {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly at: Float32Array;

  constructor(size: number, map: THREE.Texture, count: number) {
    this.at = new Float32Array(count * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0, 0);
    const material = new THREE.PointsMaterial({ size, sizeAttenuation: false, map, alphaTest: 0.5, depthTest: false, depthWrite: false, transparent: true });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 32;
  }

  set(list: number[][], colour: THREE.Color, opacity = 1): void {
    const n = Math.min(list.length, this.at.length / 3);
    for (let i = 0; i < n; i++) this.at.set([list[i]?.[0] ?? 0, list[i]?.[1] ?? 0, list[i]?.[2] ?? 0], i * 3);
    this.points.geometry.setDrawRange(0, n);
    this.points.geometry.attributes.position!.needsUpdate = true;
    this.points.material.color.copy(colour);
    this.points.material.opacity = opacity;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

export class JoinMarks {
  readonly group = new THREE.Group();
  private readonly map = ringTexture();
  private readonly free = new Layer(FREE_PX, this.map, MOST);
  private readonly taken = new Layer(TAKEN_PX, this.map, MOST);
  private readonly near = new Layer(NEAR_PX, this.map, 1);
  private readonly chosen = new Layer(CHOSEN_PX, this.map, 1);

  constructor(private ink: SceneInk, private readonly changed: () => void) {
    this.group.name = 'join-marks';
    this.group.visible = false;
    this.group.add(this.taken.points, this.free.points, this.chosen.points, this.near.points);
    view = (spec) => this.show(spec);
    this.show(shown);
  }

  setInk(ink: SceneInk): void {
    this.ink = ink;
    this.show(shown);
  }

  show(spec: JoinMarksSpec | null): void {
    this.group.visible = !!spec;
    if (spec) {
      this.free.set(spec.free, this.ink.axisY);
      this.taken.set(spec.taken, this.ink.gridStrong, TAKEN_OPACITY);
      this.near.set(spec.near ? [spec.near] : [], this.ink.select);
      this.chosen.set(spec.chosen ? [spec.chosen] : [], this.ink.hover);
    }
    this.changed();
  }

  dispose(): void {
    if (view) view = null;
    for (const l of [this.free, this.taken, this.near, this.chosen]) l.dispose();
    this.map.dispose();
  }
}
