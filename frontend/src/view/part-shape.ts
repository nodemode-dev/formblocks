import * as THREE from 'three';
import type { ColourTable } from './colours';
import { FINISH, finishAttribute } from './finish';
import { GLOW, INK, glowAttribute, inkAttribute } from './glow';
import type { PartMeshData } from './mesh-format';
import { smoothNormals } from './smooth-normals';
import { MADE } from './surface';

const BUCKETS = 4;
const LIVE = new Set<PartShape>();
let smoothOn = true;

export function setSmoothShading(on: boolean): boolean {
  if (on === smoothOn) return false;
  smoothOn = on;
  for (const shape of LIVE) shape.shade(on);
  return true;
}

export class PartShape {
  private smoothed: Float32Array | null = null;
  private shadedSmooth = false;
  readonly box: THREE.Box3;
  readonly positions: Float32Array;
  readonly triangles: number;
  private readonly position: THREE.BufferAttribute;
  private readonly normal: THREE.BufferAttribute;
  private readonly edgePosition: THREE.BufferAttribute;

  constructor(readonly mesh: PartMeshData) {
    const [x0, y0, z0, x1, y1, z1] = mesh.bounds;
    this.box = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
    if (this.box.isEmpty()) this.box.set(new THREE.Vector3(), new THREE.Vector3());
    this.positions = mesh.positions;
    this.triangles = mesh.triangles;
    this.position = new THREE.BufferAttribute(mesh.positions, 3);
    this.normal = new THREE.BufferAttribute(new Float32Array(mesh.normals), 3);
    this.edgePosition = new THREE.BufferAttribute(mesh.edges, 3);
    LIVE.add(this);
    this.shade(smoothOn);
  }

  shade(on: boolean): void {
    if (on === this.shadedSmooth) return;
    if (on) this.smoothed ??= smoothNormals(this.mesh.positions, this.mesh.normals, this.mesh.edges);
    (this.normal.array as Float32Array).set(on && this.smoothed ? this.smoothed : this.mesh.normals);
    this.normal.needsUpdate = true;
    this.shadedSmooth = on;
  }

  /** With `made` the faces in the part's own colour take a material: they are marked for it and never see-through; printed ones stay as they are. */
  faces(colour: number, table: ColourTable, own = 0, ink = '', made = false): THREE.BufferGeometry {
    const { colours, twoSided, triangles } = this.mesh;
    const rgba = new Float32Array(triangles * 12);
    const marks = made ? new Uint8Array(triangles * 3) : null;
    const buckets: number[][] = Array.from({ length: BUCKETS }, () => []);
    for (let t = 0; t < triangles; t++) {
      const c = table.faceOf(colours[t] ?? 16, colour);
      const takes = made && (colours[t] ?? 16) === 16;
      const alpha = takes ? 1 : c.a;
      for (let o = t * 12; o < t * 12 + 12; o += 4) {
        rgba[o] = c.r;
        rgba[o + 1] = c.g;
        rgba[o + 2] = c.b;
        rgba[o + 3] = alpha;
      }
      if (takes) marks?.fill(1, t * 3, t * 3 + 3);
      const bucket = (alpha < 1 ? 2 : 0) + (twoSided[t] ? 1 : 0);
      buckets[bucket]?.push(t);
    }
    const index = triangles * 3 > 65535 ? new Uint32Array(triangles * 3) : new Uint16Array(triangles * 3);
    const geometry = new THREE.BufferGeometry();
    let at = 0;
    buckets.forEach((list, bucket) => {
      const start = at;
      for (const t of list) {
        index[at++] = t * 3;
        index[at++] = t * 3 + 1;
        index[at++] = t * 3 + 2;
      }
      if (at > start) geometry.addGroup(start, at - start, bucket);
    });
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('normal', this.normal);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
    const finish = finishAttribute(colours, triangles, colour, table);
    if (finish) geometry.setAttribute(FINISH, finish);
    const glow = glowAttribute(colours, triangles, colour, table, own);
    if (glow) geometry.setAttribute(GLOW, glow);
    const inked = own ? inkAttribute(ink, triangles) : null;
    if (inked) geometry.setAttribute(INK, inked);
    if (marks) geometry.setAttribute(MADE, new THREE.BufferAttribute(marks, 1));
    geometry.boundingBox = this.box.clone();
    geometry.boundingSphere = this.box.getBoundingSphere(new THREE.Sphere());
    return geometry;
  }

  lines(colour: number, table: ColourTable): THREE.InstancedBufferGeometry {
    const { edgeColours } = this.mesh;
    const count = edgeColours.length;
    const rgba = new Float32Array(count * 8);
    for (let e = 0; e < count; e++) {
      const c = table.lineOf(edgeColours[e] ?? 24, colour);
      rgba.set([c.r, c.g, c.b, 1, c.r, c.g, c.b, 1], e * 8);
    }
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', this.edgePosition);
    geometry.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
    geometry.boundingBox = this.box.clone();
    geometry.boundingSphere = this.box.getBoundingSphere(new THREE.Sphere());
    return geometry;
  }

  optionalLines(colour: number, table: ColourTable): THREE.InstancedBufferGeometry | null {
    const { optionalEdges: ends, optionalControls: controls, optionalColours } = this.mesh;
    const count = optionalColours.length;
    if (!count) return null;
    const segA = new Float32Array(count * 6);
    const segB = new Float32Array(count * 6);
    const ctlA = new Float32Array(count * 6);
    const ctlB = new Float32Array(count * 6);
    const rgba = new Float32Array(count * 8);
    for (let s = 0; s < count; s++) {
      for (let v = 0; v < 2; v++) {
        const o = s * 6 + v * 3;
        for (let k = 0; k < 3; k++) {
          segA[o + k] = ends[s * 6 + k] ?? 0;
          segB[o + k] = ends[s * 6 + 3 + k] ?? 0;
          ctlA[o + k] = controls[s * 6 + k] ?? 0;
          ctlB[o + k] = controls[s * 6 + 3 + k] ?? 0;
        }
      }
      const c = table.lineOf(optionalColours[s] ?? 24, colour);
      rgba.set([c.r, c.g, c.b, 1, c.r, c.g, c.b, 1], s * 8);
    }
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(ends, 3));
    geometry.setAttribute('segA', new THREE.BufferAttribute(segA, 3));
    geometry.setAttribute('segB', new THREE.BufferAttribute(segB, 3));
    geometry.setAttribute('ctlA', new THREE.BufferAttribute(ctlA, 3));
    geometry.setAttribute('ctlB', new THREE.BufferAttribute(ctlB, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
    geometry.boundingBox = this.box.clone();
    geometry.boundingSphere = this.box.getBoundingSphere(new THREE.Sphere());
    return geometry;
  }

  get hasLines(): boolean {
    return this.mesh.edgeColours.length > 0;
  }
}
