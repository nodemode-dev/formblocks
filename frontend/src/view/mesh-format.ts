export interface PartMeshData {
  name: string;
  quality: number;
  triangles: number;
  bounds: [number, number, number, number, number, number];
  positions: Float32Array;
  normals: Float32Array;
  colours: Int32Array;
  edges: Float32Array;
  edgeColours: Int32Array;
  optionalEdges: Float32Array;
  optionalControls: Float32Array;
  optionalColours: Int32Array;
  twoSided: Uint8Array;
  warnings: string[];
}

export class MeshFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MeshFormatError';
  }
}

const MAGIC = 'FBMH';
const VERSION = 1;
const HEADER = 64;

const pad = (n: number): number => (n + 3) & ~3;

export function decodeMesh(buffer: ArrayBuffer): PartMeshData {
  if (buffer.byteLength < HEADER) throw new MeshFormatError('the mesh is shorter than its header');
  const view = new DataView(buffer);
  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== MAGIC) throw new MeshFormatError('the mesh does not start with FBMH');
  if (view.getUint16(4, true) !== VERSION) throw new MeshFormatError(`mesh layout ${view.getUint16(4, true)} is not known`);
  if (view.getUint16(6, true) !== HEADER) throw new MeshFormatError('the mesh header has the wrong length');
  const t = view.getUint32(8, true);
  const e = view.getUint32(12, true);
  const o = view.getUint32(16, true);
  const g = view.getUint32(20, true);
  const n = view.getUint32(24, true);
  const w = view.getUint32(28, true);
  const bounds = [0, 1, 2, 3, 4, 5].map((i) => view.getFloat32(32 + i * 4, true)) as PartMeshData['bounds'];
  const quality = view.getUint32(56, true);
  const total = view.getUint32(60, true);
  const expected = HEADER + 12 * g + 76 * t + 28 * e + 52 * o + pad(t) + pad(n) + pad(w);
  if (total !== buffer.byteLength || total !== expected) throw new MeshFormatError('the mesh length does not match its sections');

  let at = HEADER + 12 * g;
  const floats = (count: number): Float32Array => {
    const out = new Float32Array(buffer, at, count);
    at += count * 4;
    return out;
  };
  const ints = (count: number): Int32Array => {
    const out = new Int32Array(buffer, at, count);
    at += count * 4;
    return out;
  };
  const positions = floats(t * 9);
  const normals = floats(t * 9);
  const colours = ints(t);
  const edges = floats(e * 6);
  const edgeColours = ints(e);
  const optionalEdges = floats(o * 6);
  const optionalControls = floats(o * 6);
  const optionalColours = ints(o);
  const twoSided = new Uint8Array(buffer, at, t);
  at += pad(t);
  const text = new TextDecoder();
  const name = text.decode(new Uint8Array(buffer, at, n));
  at += pad(n);
  const warnings = text.decode(new Uint8Array(buffer, at, w)).split('\n').filter((line) => line.length > 0);

  return { name, quality, triangles: t, bounds, positions, normals, colours, edges, edgeColours, optionalEdges, optionalControls, optionalColours, twoSided, warnings };
}
