import type { PartMeshData } from './mesh-format';
import { PartShape } from './part-shape';

const HALF = 10;
const TOP = 0;
const BOTTOM = -24;
const EDGE = 24;
const FACE = 16;

let shared: PartShape | null = null;

function corners(): number[][] {
  const out: number[][] = [];
  for (const y of [BOTTOM, TOP]) for (const z of [-HALF, HALF]) for (const x of [-HALF, HALF]) out.push([x, y, z]);
  return out;
}

function build(): PartMeshData {
  const c = corners();
  const quads = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
  const normals = [[0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0]];
  const positions: number[] = [];
  const normal: number[] = [];
  quads.forEach((q, i) => {
    for (const tri of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
      for (const k of tri) {
        positions.push(...(c[k ?? 0] ?? [0, 0, 0]));
        normal.push(...(normals[i] ?? [0, 1, 0]));
      }
    }
  });
  const lines: Array<[number, number]> = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7], [0, 7], [1, 6], [2, 5], [3, 4]];
  const edges: number[] = [];
  for (const [a, b] of lines) edges.push(...(c[a] ?? []), ...(c[b] ?? []));
  const triangles = positions.length / 9;
  return {
    name: '',
    quality: 0,
    triangles,
    bounds: [-HALF, BOTTOM, -HALF, HALF, TOP, HALF],
    positions: new Float32Array(positions),
    normals: new Float32Array(normal),
    colours: new Int32Array(triangles).fill(FACE),
    edges: new Float32Array(edges),
    edgeColours: new Int32Array(lines.length).fill(EDGE),
    optionalEdges: new Float32Array(0),
    optionalControls: new Float32Array(0),
    optionalColours: new Int32Array(0),
    twoSided: new Uint8Array(triangles).fill(1),
    warnings: [],
  };
}

export function missingShape(): PartShape {
  shared ??= new PartShape(build());
  return shared;
}
