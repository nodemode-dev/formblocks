import * as THREE from 'three';
import { scenePose } from './axes';
import { Batch, type Tint } from './batch';
import type { ColourTable } from './colours';
import type { GhostSpec } from './doc-types';
import type { Materials } from './materials';
import type { ShapeStore } from './shapes';
import type { SceneInk } from './tokens';

const NONE: Tint = [0, 0, 0, 0];
const BLOCKED_WASH = 0.45;
const MARKS = 64;
const MARK_PX = 7;

export class Ghost {
  readonly group = new THREE.Group();
  private batch: Batch | null = null;
  private spec: GhostSpec | null = null;
  private inside = true;
  private readonly matrix = new THREE.Matrix4();
  private readonly markAt = new Float32Array(MARKS * 3);
  private readonly marks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;

  constructor(
    private readonly shapes: ShapeStore,
    private readonly table: ColourTable,
    private readonly materials: Materials,
    private ink: SceneInk,
    private readonly changed: () => void,
    private readonly tableReady: Promise<void>,
  ) {
    this.group.name = 'ghost';
    this.group.renderOrder = 10;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.markAt, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0, 0);
    const material = new THREE.PointsMaterial({ size: MARK_PX, sizeAttenuation: false, depthTest: false, transparent: true });
    this.marks = new THREE.Points(geometry, material);
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 20;
    this.group.add(this.marks);
  }

  get active(): boolean {
    return this.spec !== null;
  }

  set(spec: GhostSpec | null): void {
    const before = this.spec;
    this.spec = spec;
    if (!spec) {
      this.drop();
      this.changed();
      return;
    }
    if (!before || !this.batch || before.part.toLowerCase() !== spec.part.toLowerCase() || before.colour !== spec.colour) {
      this.drop();
      this.make(spec);
    }
    this.place();
  }

  private get shown(): boolean {
    return this.inside && this.spec?.position.length === 3;
  }

  setInside(inside: boolean): void {
    if (inside === this.inside) return;
    this.inside = inside;
    this.group.visible = this.shown;
    this.changed();
  }

  setInk(ink: SceneInk): void {
    this.ink = ink;
    this.place();
  }

  dispose(): void {
    this.drop();
    this.marks.geometry.dispose();
    this.marks.material.dispose();
  }

  private make(spec: GhostSpec): void {
    const batch = new Batch(spec.part, spec.colour, this.group, this.materials, this.materials.ghostFaces, this.materials.ghostLines);
    this.batch = batch;
    batch.add('ghost', this.matrix, NONE, this.line());
    void Promise.all([this.shapes.load(spec.part), this.tableReady]).then(([shape]) => {
      if (!shape || this.batch !== batch) return;
      batch.attach(shape, this.table);
      this.changed();
    });
  }

  private line(): Tint {
    const c = this.spec?.blocked ? this.ink.blocked : this.ink.ghost;
    return [c.r, c.g, c.b, 1];
  }

  private place(): void {
    const spec = this.spec;
    if (!spec || !this.batch) return;
    scenePose(spec.position, spec.rotation, this.matrix);
    this.batch.setMatrix(0, this.matrix);
    const b = this.ink.blocked;
    this.batch.setTint(0, spec.blocked ? [b.r, b.g, b.b, BLOCKED_WASH] : NONE, this.line());
    this.marks.material.color.copy(this.ink.select);
    const marks = spec.blocked ? [] : (spec.marks ?? []).slice(0, MARKS);
    marks.forEach((m, i) => this.markAt.set([m[0] ?? 0, m[1] ?? 0, m[2] ?? 0], i * 3));
    this.marks.geometry.setDrawRange(0, marks.length);
    this.marks.geometry.attributes.position!.needsUpdate = true;
    this.group.visible = this.shown;
    this.changed();
  }

  private drop(): void {
    this.batch?.dispose();
    this.batch = null;
    this.marks.geometry.setDrawRange(0, 0);
  }

  static many(
    shapes: ShapeStore,
    table: ColourTable,
    materials: Materials,
    ink: () => SceneInk,
    changed: () => void,
    tableReady: Promise<void>,
  ): GhostSet {
    return new GhostSet(() => new Ghost(shapes, table, materials, ink(), changed, tableReady), ink, changed);
  }
}

export class GhostSet {
  readonly group = new THREE.Group();
  private readonly ghosts = new Map<string, Ghost>();

  constructor(private readonly make: () => Ghost, private readonly ink: () => SceneInk, private readonly changed: () => void) {
    this.group.name = 'drag-ghosts';
  }

  set(specs: ReadonlyArray<GhostSpec & { id: string }> | null): void {
    const keep = new Set<string>();
    const ink = this.ink();
    for (const spec of specs ?? []) {
      keep.add(spec.id);
      let ghost = this.ghosts.get(spec.id);
      if (!ghost) {
        ghost = this.make();
        this.ghosts.set(spec.id, ghost);
        this.group.add(ghost.group);
      }
      ghost.setInk(ink);
      ghost.set(spec);
    }
    for (const [id, ghost] of this.ghosts) {
      if (keep.has(id)) continue;
      this.group.remove(ghost.group);
      ghost.dispose();
      this.ghosts.delete(id);
    }
    this.changed();
  }
}
