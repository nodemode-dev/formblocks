import * as THREE from 'three';
import type { ColourTable } from './colours';
import { FACE_TINT, LINE_TINT, type FaceSet, type Materials } from './materials';
import type { PartShape } from './part-shape';

const FIRST = 8;

export type Tint = readonly [number, number, number, number];

function same(kept: Float32Array, at: number, next: ArrayLike<number>): boolean {
  for (let i = 0; i < next.length; i++) if (kept[at + i] !== Math.fround(next[i] ?? 0)) return false;
  return true;
}

export class Batch {
  shape: PartShape | null = null;
  count = 0;
  private linesOn = true;
  owners: string[] = [];
  private capacity = FIRST;
  private matrices = new Float32Array(FIRST * 16);
  private faceTints = new Float32Array(FIRST * 4);
  private lineTints = new Float32Array(FIRST * 4);
  private faces: THREE.InstancedMesh | null = null;
  private lines: THREE.LineSegments[] = [];
  private matrixAttr: THREE.InstancedBufferAttribute | null = null;
  private faceAttr: THREE.InstancedBufferAttribute | null = null;
  private lineAttr: THREE.InstancedBufferAttribute | null = null;

  constructor(
    readonly part: string,
    readonly colour: number,
    private readonly parent: THREE.Object3D,
    private readonly materials: Materials,
    private readonly faceSet: FaceSet,
    private readonly lineMaterial: THREE.Material,
  ) {}

  add(owner: string, matrix: THREE.Matrix4, face: Tint, line: Tint): number {
    if (this.count === this.capacity) this.grow();
    const slot = this.count++;
    this.owners[slot] = owner;
    this.write(slot, matrix, face, line);
    this.sync();
    return slot;
  }

  remove(slot: number): string | null {
    const last = --this.count;
    let moved: string | null = null;
    if (slot !== last) {
      moved = this.owners[last] ?? null;
      this.owners[slot] = moved ?? '';
      this.matrices.copyWithin(slot * 16, last * 16, last * 16 + 16);
      this.faceTints.copyWithin(slot * 4, last * 4, last * 4 + 4);
      this.lineTints.copyWithin(slot * 4, last * 4, last * 4 + 4);
      this.mark(slot);
    }
    this.owners.length = this.count;
    this.sync();
    return moved;
  }

  setMatrix(slot: number, matrix: THREE.Matrix4): void {
    if (same(this.matrices, slot * 16, matrix.elements)) return;
    matrix.toArray(this.matrices, slot * 16);
    this.matrixAttr?.addUpdateRange(slot * 16, 16);
    if (this.matrixAttr) this.matrixAttr.needsUpdate = true;
  }

  setTint(slot: number, face: Tint, line: Tint): void {
    if (same(this.faceTints, slot * 4, face) && same(this.lineTints, slot * 4, line)) return;
    this.faceTints.set(face, slot * 4);
    this.lineTints.set(line, slot * 4);
    for (const [attr, size] of [[this.faceAttr, 4], [this.lineAttr, 4]] as const) {
      if (!attr) continue;
      attr.addUpdateRange(slot * size, size);
      attr.needsUpdate = true;
    }
  }

  showLines(on: boolean): void {
    if (on === this.linesOn) return;
    this.linesOn = on;
    this.sync();
  }

  matrixAt(slot: number, out: THREE.Matrix4): THREE.Matrix4 {
    return out.fromArray(this.matrices, slot * 16);
  }

  attach(shape: PartShape, table: ColourTable): void {
    this.shape = shape;
    this.build(table);
  }

  recolour(table: ColourTable): void {
    if (this.shape) this.build(table);
  }

  dispose(): void {
    this.drop();
    this.shape = null;
  }

  private write(slot: number, matrix: THREE.Matrix4, face: Tint, line: Tint): void {
    matrix.toArray(this.matrices, slot * 16);
    this.faceTints.set(face, slot * 4);
    this.lineTints.set(line, slot * 4);
    this.mark(slot);
  }

  private mark(slot: number): void {
    const pairs: Array<[THREE.InstancedBufferAttribute | null, number]> = [[this.matrixAttr, 16], [this.faceAttr, 4], [this.lineAttr, 4]];
    for (const [attr, size] of pairs) {
      if (!attr) continue;
      attr.addUpdateRange(slot * size, size);
      attr.needsUpdate = true;
    }
  }

  private sync(): void {
    if (this.faces) {
      this.faces.count = this.count;
      this.faces.visible = this.count > 0;
    }
    for (const lines of this.lines) {
      (lines.geometry as THREE.InstancedBufferGeometry).instanceCount = this.count;
      lines.visible = this.count > 0 && this.linesOn;
    }
  }

  private grow(): void {
    this.capacity *= 2;
    const grow = (from: Float32Array, size: number): Float32Array<ArrayBuffer> => {
      const to = new Float32Array(this.capacity * size);
      to.set(from);
      return to;
    };
    this.matrices = grow(this.matrices, 16);
    this.faceTints = grow(this.faceTints, 4);
    this.lineTints = grow(this.lineTints, 4);
    if (this.shape) this.rebind();
  }

  private build(table: ColourTable): void {
    const shape = this.shape;
    if (!shape) return;
    this.drop();
    const faces = new THREE.InstancedMesh(shape.faces(this.colour, table), this.materials.faceList(this.faceSet), this.capacity);
    faces.frustumCulled = false;
    faces.matrixAutoUpdate = false;
    this.faces = faces;
    this.parent.add(faces);
    const ghost = this.faceSet === this.materials.ghostFaces;
    const optional = shape.optionalLines(this.colour, table);
    const sets: Array<[THREE.BufferGeometry | null, THREE.Material]> = [
      [shape.hasLines ? shape.lines(this.colour, table) : null, this.lineMaterial],
      [optional, ghost ? this.materials.ghostOptional : this.materials.optional],
    ];
    for (const [geometry, material] of sets) {
      if (!geometry) continue;
      const lines = new THREE.LineSegments(geometry, material);
      lines.frustumCulled = false;
      lines.matrixAutoUpdate = false;
      this.lines.push(lines);
      this.parent.add(lines);
    }
    this.rebind();
  }

  private rebind(): void {
    this.matrixAttr = new THREE.InstancedBufferAttribute(this.matrices, 16);
    this.faceAttr = new THREE.InstancedBufferAttribute(this.faceTints, 4);
    this.lineAttr = new THREE.InstancedBufferAttribute(this.lineTints, 4);
    for (const attr of [this.matrixAttr, this.faceAttr, this.lineAttr]) attr.setUsage(THREE.DynamicDrawUsage);
    if (this.faces) {
      this.faces.instanceMatrix = this.matrixAttr;
      this.faces.geometry.setAttribute(FACE_TINT, this.faceAttr);
    }
    for (const lines of this.lines) {
      lines.geometry.setAttribute('instanceMatrix', this.matrixAttr);
      lines.geometry.setAttribute(LINE_TINT, this.lineAttr);
      Reflect.deleteProperty(lines.geometry, '_maxInstanceCount');
    }
    this.sync();
  }

  private drop(): void {
    for (const object of [this.faces, ...this.lines]) {
      if (!object) continue;
      object.removeFromParent();
      object.geometry.dispose();
      if (object instanceof THREE.InstancedMesh) object.dispose();
    }
    this.faces = null;
    this.lines = [];
    this.matrixAttr = this.faceAttr = this.lineAttr = null;
  }
}
