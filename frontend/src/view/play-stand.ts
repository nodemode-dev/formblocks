import * as THREE from 'three';
import type { PlayPart, PlayState } from './model-scene';

/** Whatever holds parts a plan can move: the open model, or the stand-in below. */
export interface PlayStage {
  playParts(): PlayPart[];
  setPlay(states: Map<string, PlayState | null> | null, reach?: THREE.Box3 | null): void;
}

const STUD = 20;
const BRICK = 24;
const EDGE = new THREE.Color('#20262e');
const PAINTS: Record<number, string> = { 1: '#1f6fc2', 4: '#c8322b', 14: '#eebd2c', 15: '#e9ebee' };

/** Width and depth in studs, corner in studs, layer, step and colour of each box: a small stepped tower. */
const BOXES: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
  [4, 2, -4, -3, 0, 1, 1], [4, 2, 0, -3, 0, 1, 1], [4, 2, -4, 1, 0, 1, 1], [4, 2, 0, 1, 0, 1, 1], [2, 2, -4, -1, 0, 1, 15], [2, 2, 2, -1, 0, 1, 15],
  [2, 4, -3, -2, 1, 2, 4], [2, 4, 1, -2, 1, 2, 4], [2, 2, -1, -2, 1, 2, 15], [2, 2, -1, 0, 1, 2, 15],
  [4, 2, -2, -2, 2, 3, 14], [4, 2, -2, 0, 2, 3, 14],
  [2, 2, -2, -1, 3, 4, 1], [2, 2, 0, -1, 3, 4, 1], [2, 2, -1, -1, 4, 5, 4],
];

interface Stood { part: PlayPart; group: THREE.Group; faces: THREE.MeshStandardMaterial; edges: THREE.LineBasicMaterial; outline: THREE.LineSegments; ink: THREE.LineBasicMaterial }

/** A small stack of plain boxes to show an animation type on when no model is open. */
export class StandIn implements PlayStage {
  readonly root = new THREE.Group();
  readonly box = new THREE.Box3();
  private readonly stood: Stood[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor() {
    BOXES.forEach(([w, d, x, z, layer, step, colour], i) => {
      const body = new THREE.BoxGeometry(w * STUD - 0.6, BRICK - 0.6, d * STUD - 0.6);
      const lines = new THREE.EdgesGeometry(body);
      this.geometries.push(body, lines);
      const world = new THREE.Matrix4().makeTranslation((x + w / 2) * STUD, (layer + 0.5) * BRICK, (z + d / 2) * STUD);
      const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3().setFromMatrixPosition(world), new THREE.Vector3(w * STUD, BRICK, d * STUD));
      const faces = new THREE.MeshStandardMaterial({ color: PAINTS[colour] ?? PAINTS[15], roughness: 0.45, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      const edges = new THREE.LineBasicMaterial({ color: EDGE, transparent: true });
      const ink = new THREE.LineBasicMaterial({ transparent: true, depthWrite: false });
      const group = new THREE.Group();
      group.add(new THREE.Mesh(body, faces), new THREE.LineSegments(lines, edges));
      group.matrixAutoUpdate = false;
      const outline = new THREE.LineSegments(lines, ink);
      outline.matrixAutoUpdate = false;
      outline.matrix.copy(world);
      this.root.add(group, outline);
      this.box.union(box);
      this.stood.push({ part: { key: `stand${i}`, id: `stand${i}`, part: '', colour, step, order: i, world, box }, group, faces, edges, outline, ink });
    });
    this.setPlay(null);
  }

  playParts(): PlayPart[] {
    return this.stood.map((s) => s.part);
  }

  setPlay(states: Map<string, PlayState | null> | null): void {
    for (const s of this.stood) {
      const st = states ? states.get(s.part.key) ?? null : null;
      const seen = st ? st.opacity ?? 1 : states ? 0 : 1;
      s.group.visible = seen > 0.01;
      s.group.matrix.copy(st?.matrix ?? s.part.world);
      s.group.matrixWorldNeedsUpdate = true;
      s.faces.opacity = s.edges.opacity = seen;
      s.faces.depthWrite = seen > 0.6;
      s.edges.color.copy(EDGE);
      const line = st?.line;
      if (line) s.edges.color.setRGB(EDGE.r + (line[0] - EDGE.r) * line[3], EDGE.g + (line[1] - EDGE.g) * line[3], EDGE.b + (line[2] - EDGE.b) * line[3]);
      const outline = st?.outline;
      s.outline.visible = outline !== undefined && outline[3] > 0.01;
      if (outline) {
        s.ink.color.setRGB(outline[0], outline[1], outline[2]);
        s.ink.opacity = outline[3];
      }
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const g of this.geometries) g.dispose();
    for (const s of this.stood) for (const m of [s.faces, s.edges, s.ink]) m.dispose();
  }
}
