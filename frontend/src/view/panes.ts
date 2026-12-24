import * as THREE from 'three';
import { CameraRig } from './camera';
import type { ViewName } from './doc-types';
import { aimOf } from './named-views';
import { boxAt, cubeSpot } from './spot';

export type Layout = 'single' | 'quad' | 'horizontal' | 'vertical';
export const LAYOUTS: Layout[] = ['single', 'quad', 'horizontal', 'vertical'];

export interface Rect { x: number; y: number; w: number; h: number }

export interface CubeWords { label: string; faces: Record<Face, string>; look: string }

type Face = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

const GAP = 2;
export const CUBE_ROOM = 1.4;
const OTHERS: Record<Layout, ViewName[]> = { single: [], quad: ['top', 'front', 'right'], horizontal: ['top'], vertical: ['top'] };

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

const FACES: Array<{ face: Face; u: THREE.Vector3; v: THREE.Vector3 }> = [
  { face: 'front', u: v(1, 0, 0), v: v(0, 1, 0) },
  { face: 'back', u: v(-1, 0, 0), v: v(0, 1, 0) },
  { face: 'right', u: v(0, 0, -1), v: v(0, 1, 0) },
  { face: 'left', u: v(0, 0, 1), v: v(0, 1, 0) },
  { face: 'top', u: v(1, 0, 0), v: v(0, 0, -1) },
  { face: 'bottom', u: v(1, 0, 0), v: v(0, 0, 1) },
];

const flip = (p: THREE.Vector3): THREE.Vector3 => new THREE.Vector3(p.x, -p.y, p.z);

const matrix3d = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, t: THREE.Vector3): string =>
  `matrix3d(${[x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, t.x, t.y, t.z, 1].map((n) => +n.toFixed(6)).join(',')})`;

export function paneRects(layout: Layout, w: number, h: number): Rect[] {
  const hw = Math.max(1, Math.floor((w - GAP) / 2));
  const hh = Math.max(1, Math.floor((h - GAP) / 2));
  const rw = Math.max(1, w - hw - GAP);
  const rh = Math.max(1, h - hh - GAP);
  if (layout === 'quad') return [{ x: 0, y: 0, w: hw, h: hh }, { x: hw + GAP, y: 0, w: rw, h: hh }, { x: 0, y: hh + GAP, w: hw, h: rh }, { x: hw + GAP, y: hh + GAP, w: rw, h: rh }];
  if (layout === 'horizontal') return [{ x: 0, y: 0, w, h: hh }, { x: 0, y: hh + GAP, w, h: rh }];
  if (layout === 'vertical') return [{ x: 0, y: 0, w: hw, h }, { x: hw + GAP, y: 0, w: rw, h }];
  return [{ x: 0, y: 0, w, h }];
}

export class ViewCube {
  readonly el: HTMLElement;
  private readonly turnEl: HTMLElement;
  private shown = '';
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();

  constructor(words: CubeWords, pick: (from: THREE.Vector3, up: THREE.Vector3) => void) {
    this.el = document.createElement('div');
    this.el.className = 'fb-cube';
    this.el.setAttribute('aria-hidden', 'true');
    this.turnEl = document.createElement('div');
    this.turnEl.className = 'fb-cube-turn';
    this.el.append(this.turnEl);
    for (const f of FACES) {
      const n = f.u.clone().cross(f.v);
      const face = document.createElement('div');
      face.className = 'fb-cube-face';
      face.dataset.face = f.face;
      face.style.transform = `${matrix3d(flip(f.u), flip(f.v).negate(), flip(n), v(0, 0, 0))} translateZ(calc(var(--cube-size) / 2))`;
      const label = document.createElement('span');
      label.className = 'fb-cube-label';
      label.textContent = words.faces[f.face];
      face.append(label);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const from = n.clone().addScaledVector(f.u, c - 1).addScaledVector(f.v, 1 - r).normalize();
        const up = Math.abs(from.y) > 0.99 ? f.v.clone() : v(0, 1, 0);
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.tabIndex = -1;
        cell.className = 'fb-cube-cell';
        cell.dataset.kind = r === 1 && c === 1 ? 'face' : r === 1 || c === 1 ? 'edge' : 'corner';
        cell.title = words.look;
        cell.addEventListener('click', (e) => { e.stopPropagation(); pick(from.clone(), up.clone()); });
        face.append(cell);
      }
      this.turnEl.append(face);
    }
  }

  place(r: Rect): void {
    const spot = cubeSpot();
    this.el.classList.toggle('is-put', spot !== null);
    if (!spot) { this.el.style.transform = `translate(${r.x + r.w}px, ${r.y}px)`; return; }
    const size = this.el.offsetWidth;
    const room = size * CUBE_ROOM;
    const at = boxAt(spot, room, room, r);
    this.el.style.transform = `translate(${r.x + at.x + (room - size) / 2}px, ${r.y + at.y + (room - size) / 2}px)`;
  }

  turn(camera: THREE.Camera): void {
    this.m.makeRotationFromQuaternion(this.q.copy(camera.quaternion).invert());
    const e = this.m.elements;
    const s = [1, -1, 1];
    const cols = [0, 1, 2].map((j) => v(e[j * 4] ?? 0, e[j * 4 + 1] ?? 0, e[j * 4 + 2] ?? 0).multiply(v(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1)).multiplyScalar(s[j] ?? 1));
    const next = matrix3d(cols[0] as THREE.Vector3, cols[1] as THREE.Vector3, cols[2] as THREE.Vector3, v(0, 0, 0));
    if (next === this.shown) return;
    this.shown = next;
    this.turnEl.style.transform = next;
  }

  dispose(): void {
    this.el.remove();
  }
}

export interface Pane { rect: Rect; rig: CameraRig; auto: ViewName | null; cube: ViewCube; cover: HTMLElement }

export function passiveRig(name: ViewName, box: THREE.Box3, rect: Rect): CameraRig {
  const rig = new CameraRig();
  rig.size(rect.w, rect.h);
  rig.setBounds(box);
  rig.setOrthographic(true);
  const aim = aimOf(name);
  rig.look(aim.from, aim.up, box, false);
  return rig;
}

export const othersOf = (layout: Layout): ViewName[] => OTHERS[layout];
