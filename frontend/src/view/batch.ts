import * as THREE from 'three';
import type { ColourTable } from './colours';
import { FACE_TINT, FADE, LINE_TINT, type FaceSet, type Materials, type Skin } from './materials';
import type { PartShape } from './part-shape';
import { SEED, seedOf, type Surface } from './surface';
import { wideMesh } from './wide-lines';

const FIRST = 8;

/** A batch drawn see-through (`fade`) or as hidden-line outlines only (`outline`), on geometry it shares with its likes. */
export interface BatchLook {
  how: 'fade' | 'outline';
  geometry: SharedGeometry;
}

export interface SharedGeometry {
  faces: THREE.BufferGeometry;
  lines: THREE.InstancedBufferGeometry | null;
  optional: THREE.InstancedBufferGeometry | null;
}

/** How a part looks beside its colour; parts that look alike are drawn together. */
export interface Finish { glow: number; ink: string; surface: Surface | null }
export const PLASTIC: Finish = { glow: 0, ink: '', surface: null };

export function sharedGeometry(shape: PartShape, colour: number, table: ColourTable, finish: Finish): SharedGeometry {
  return { faces: shape.faces(colour, table, finish.glow, finish.ink, finish.surface !== null), lines: shape.hasLines ? shape.lines(colour, table) : null, optional: shape.optionalLines(colour, table) };
}

function alike<G extends THREE.BufferGeometry>(from: G, to: G): G {
  to.setIndex(from.index);
  for (const [name, attribute] of Object.entries(from.attributes)) to.setAttribute(name, attribute);
  for (const g of from.groups) to.addGroup(g.start, g.count, g.materialIndex);
  to.boundingBox = from.boundingBox;
  to.boundingSphere = from.boundingSphere;
  return to;
}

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
  private strips: THREE.Mesh[] = [];
  private wide = false;
  private order: number | null = null;
  private matrixAttr: THREE.InstancedBufferAttribute | null = null;
  private faceAttr: THREE.InstancedBufferAttribute | null = null;
  private lineAttr: THREE.InstancedBufferAttribute | null = null;
  private mask: THREE.InstancedMesh | null = null;
  private fades = new Float32Array(0);
  private fadeAttr: THREE.InstancedBufferAttribute | null = null;
  private seeds = new Float32Array(0);
  private seedAttr: THREE.InstancedBufferAttribute | null = null;

  constructor(
    readonly part: string,
    readonly colour: number,
    private readonly parent: THREE.Object3D,
    private readonly materials: Materials,
    private readonly faceSet: FaceSet,
    private readonly lineMaterial: THREE.Material,
    readonly look: BatchLook | null = null,
    readonly finish: Finish = PLASTIC,
  ) {
    if (look) this.fades = new Float32Array(FIRST).fill(1);
    if (finish.surface) this.seeds = new Float32Array(FIRST);
  }

  get glow(): number { return this.finish.glow; }

  private skin(): Skin {
    return this.finish.surface ? this.materials.skinOf(this.finish.surface) : this.materials;
  }

  add(owner: string, matrix: THREE.Matrix4, face: Tint, line: Tint, seen = 1): number {
    if (this.count === this.capacity) this.grow();
    const slot = this.count++;
    this.owners[slot] = owner;
    this.setSeed(slot, seedOf(owner));
    this.write(slot, matrix, face, line);
    this.setFade(slot, seen);
    this.sync();
    return slot;
  }

  setFade(slot: number, seen: number): void {
    if (!this.look || this.fades[slot] === Math.fround(seen)) return;
    this.fades[slot] = seen;
    if (!this.fadeAttr) return;
    this.fadeAttr.addUpdateRange(slot, 1);
    this.fadeAttr.needsUpdate = true;
  }

  private setSeed(slot: number, seed: number): void {
    if (!this.finish.surface || this.seeds[slot] === Math.fround(seed)) return;
    this.seeds[slot] = seed;
    if (!this.seedAttr) return;
    this.seedAttr.addUpdateRange(slot, 1);
    this.seedAttr.needsUpdate = true;
  }

  seedAt(slot: number): number { return this.seeds[slot] ?? 0; }

  /** Where this batch is drawn among the see-through ones: its depth first, then its faces, then its edges. */
  setOrder(first: number): void {
    if (this.mask) this.mask.renderOrder = first;
    if (this.faces) this.faces.renderOrder = first + 1;
    this.order = first + 2;
    for (const lines of [...this.lines, ...this.strips]) lines.renderOrder = first + 2;
  }

  /** Draws the edge lines as strips of the pen's width in place of the one-pixel lines. */
  setWide(on: boolean): void {
    if (on === this.wide) return;
    this.wide = on;
    if (on && !this.strips.length && this.lines.length) {
      this.makeStrips();
      this.rebind();
    } else this.sync();
  }

  private makeStrips(): void {
    for (const lines of this.lines) {
      const strip = wideMesh(lines.geometry, this.materials.wideOf(lines.material as THREE.Material));
      if (this.order !== null) strip.renderOrder = this.order;
      this.strips.push(strip);
      this.parent.add(strip);
    }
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
      this.setFade(slot, this.fades[last] ?? 1);
      this.setSeed(slot, this.seeds[last] ?? 0);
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
    if (this.mask) {
      this.mask.count = this.count;
      this.mask.visible = this.count > 0;
    }
    for (const [set, on] of [[this.lines, !this.wide], [this.strips, this.wide]] as const) {
      for (const lines of set) {
        (lines.geometry as THREE.InstancedBufferGeometry).instanceCount = this.count;
        lines.visible = this.count > 0 && this.linesOn && on;
      }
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
    if (this.look) this.fades = grow(this.fades, 1);
    if (this.finish.surface) this.seeds = grow(this.seeds, 1);
    if (this.shape) this.rebind();
  }

  private build(table: ColourTable): void {
    const shape = this.shape;
    if (!shape) return;
    this.drop();
    if (this.look) { this.buildLook(this.look); return; }
    const { glow, ink, surface } = this.finish;
    const ghost = this.faceSet === this.materials.ghostFaces;
    const set = !surface ? this.faceSet : ghost ? this.skin().ghostFaces : this.skin().faces;
    const faces = new THREE.InstancedMesh(shape.faces(this.colour, table, glow, ink, surface !== null), this.materials.faceList(set), this.capacity);
    faces.frustumCulled = false;
    faces.matrixAutoUpdate = false;
    this.faces = faces;
    this.parent.add(faces);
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
    if (this.wide) this.makeStrips();
    this.rebind();
  }

  private buildLook(look: BatchLook): void {
    const m = this.materials;
    const fading = look.how === 'fade';
    const mesh = (set: FaceSet): THREE.InstancedMesh => {
      const made = new THREE.InstancedMesh(alike(look.geometry.faces, new THREE.BufferGeometry()), m.faceList(set), this.capacity);
      made.customDepthMaterial = m.fadeDepth;
      made.userData.noShadow = set === m.maskFaces;
      return made;
    };
    this.mask = mesh(m.maskFaces);
    this.faces = fading ? mesh(this.skin().fadeFaces) : null;
    const sets: Array<[THREE.InstancedBufferGeometry | null, THREE.Material]> = [
      [look.geometry.lines, fading ? m.fadeLines : m.outlineLines],
      [look.geometry.optional, fading ? m.fadeOptional : m.outlineOptional],
    ];
    for (const [geometry, material] of sets) if (geometry) this.lines.push(new THREE.LineSegments(alike(geometry, new THREE.InstancedBufferGeometry()), material));
    for (const object of [this.mask, this.faces, ...this.lines]) {
      if (!object) continue;
      object.frustumCulled = false;
      object.matrixAutoUpdate = false;
      this.parent.add(object);
    }
    if (this.wide) this.makeStrips();
    this.rebind();
  }

  private rebind(): void {
    this.matrixAttr = new THREE.InstancedBufferAttribute(this.matrices, 16);
    if (this.look) this.fadeAttr = new THREE.InstancedBufferAttribute(this.fades, 1).setUsage(THREE.DynamicDrawUsage);
    this.faceAttr = new THREE.InstancedBufferAttribute(this.faceTints, 4);
    this.lineAttr = new THREE.InstancedBufferAttribute(this.lineTints, 4);
    if (this.finish.surface) this.seedAttr = new THREE.InstancedBufferAttribute(this.seeds, 1).setUsage(THREE.DynamicDrawUsage);
    for (const attr of [this.matrixAttr, this.faceAttr, this.lineAttr]) attr.setUsage(THREE.DynamicDrawUsage);
    for (const mesh of [this.mask, this.faces]) {
      if (!mesh) continue;
      mesh.instanceMatrix = this.matrixAttr;
      mesh.geometry.setAttribute(FACE_TINT, this.faceAttr);
      if (this.fadeAttr) mesh.geometry.setAttribute(FADE, this.fadeAttr);
      if (this.seedAttr) mesh.geometry.setAttribute(SEED, this.seedAttr);
    }
    for (const lines of [...this.lines, ...this.strips]) {
      lines.geometry.setAttribute('instanceMatrix', this.matrixAttr);
      lines.geometry.setAttribute(LINE_TINT, this.lineAttr);
      if (this.fadeAttr) lines.geometry.setAttribute(FADE, this.fadeAttr);
      Reflect.deleteProperty(lines.geometry, '_maxInstanceCount');
    }
    this.sync();
  }

  private drop(): void {
    for (const object of [this.mask, this.faces, ...this.lines, ...this.strips]) {
      if (!object) continue;
      object.removeFromParent();
      object.geometry.dispose();
      if (object instanceof THREE.InstancedMesh) object.dispose();
    }
    this.mask = null;
    this.faces = null;
    this.lines = [];
    this.strips = [];
    this.matrixAttr = this.faceAttr = this.lineAttr = this.fadeAttr = this.seedAttr = null;
  }
}
