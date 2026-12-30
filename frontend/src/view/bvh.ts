export const TEX_W = 2048;
const BINS = 12;
const LEAF = 4;

/** `places` says of each triangle which part it belongs to, counted from 1, where that matters for its material. */
export interface TraceInput { positions: Float32Array; normals: Float32Array; materials: Uint32Array; places: Uint32Array }
export interface TraceData { nodes: Float32Array; nodeRows: number; tris: Float32Array; triRows: number; triangles: number }

function rowsFor(texels: number): number {
  return Math.max(1, Math.ceil(texels / TEX_W));
}

export function buildTrace(input: TraceInput): TraceData {
  const { positions, normals, materials, places } = input;
  const n = materials.length;
  const order = new Uint32Array(n);
  const cen = new Float32Array(n * 3);
  const lo = new Float32Array(n * 3);
  const hi = new Float32Array(n * 3);
  for (let t = 0; t < n; t++) {
    order[t] = t;
    for (let k = 0; k < 3; k++) {
      const a = positions[t * 9 + k] ?? 0;
      const b = positions[t * 9 + 3 + k] ?? 0;
      const c = positions[t * 9 + 6 + k] ?? 0;
      const l = Math.min(a, b, c);
      const h = Math.max(a, b, c);
      lo[t * 3 + k] = l;
      hi[t * 3 + k] = h;
      cen[t * 3 + k] = (l + h) / 2;
    }
  }
  const maxNodes = Math.max(1, 2 * n);
  const nodes = new Float32Array(rowsFor(maxNodes * 2) * TEX_W * 4);
  let used = 1;
  const stack: Array<[number, number, number]> = [[0, 0, n]];
  const binLo = new Float32Array(BINS * 3);
  const binHi = new Float32Array(BINS * 3);
  const binCount = new Uint32Array(BINS);
  const area = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number => {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    return dx < 0 ? 0 : dx * dy + dy * dz + dz * dx;
  };
  while (stack.length) {
    const [node, start, end] = stack.pop() as [number, number, number];
    let bx0 = Infinity, by0 = Infinity, bz0 = Infinity, bx1 = -Infinity, by1 = -Infinity, bz1 = -Infinity;
    let cx0 = Infinity, cy0 = Infinity, cz0 = Infinity, cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity;
    for (let i = start; i < end; i++) {
      const t = order[i] as number;
      bx0 = Math.min(bx0, lo[t * 3] as number); by0 = Math.min(by0, lo[t * 3 + 1] as number); bz0 = Math.min(bz0, lo[t * 3 + 2] as number);
      bx1 = Math.max(bx1, hi[t * 3] as number); by1 = Math.max(by1, hi[t * 3 + 1] as number); bz1 = Math.max(bz1, hi[t * 3 + 2] as number);
      const x = cen[t * 3] as number, y = cen[t * 3 + 1] as number, z = cen[t * 3 + 2] as number;
      cx0 = Math.min(cx0, x); cy0 = Math.min(cy0, y); cz0 = Math.min(cz0, z);
      cx1 = Math.max(cx1, x); cy1 = Math.max(cy1, y); cz1 = Math.max(cz1, z);
    }
    const o = node * 8;
    if (n === 0) { bx0 = by0 = bz0 = 1e30; bx1 = by1 = bz1 = -1e30; }
    nodes[o] = bx0; nodes[o + 1] = by0; nodes[o + 2] = bz0;
    nodes[o + 4] = bx1; nodes[o + 5] = by1; nodes[o + 6] = bz1;
    const count = end - start;
    const leaf = (): void => { nodes[o + 3] = count; nodes[o + 7] = start; };
    if (count <= LEAF) { leaf(); continue; }
    const ext = [cx1 - cx0, cy1 - cy0, cz1 - cz0];
    const base = [cx0, cy0, cz0];
    let bestCost = Infinity, bestAxis = -1, bestSplit = 0;
    for (let axis = 0; axis < 3; axis++) {
      const e = ext[axis] as number;
      if (e < 1e-6) continue;
      binLo.fill(Infinity); binHi.fill(-Infinity); binCount.fill(0);
      const b0 = base[axis] as number;
      for (let i = start; i < end; i++) {
        const t = order[i] as number;
        const b = Math.min(BINS - 1, Math.floor(((cen[t * 3 + axis] as number) - b0) / e * BINS));
        binCount[b] = (binCount[b] as number) + 1;
        for (let k = 0; k < 3; k++) {
          binLo[b * 3 + k] = Math.min(binLo[b * 3 + k] as number, lo[t * 3 + k] as number);
          binHi[b * 3 + k] = Math.max(binHi[b * 3 + k] as number, hi[t * 3 + k] as number);
        }
      }
      const leftArea = new Float32Array(BINS);
      const leftCount = new Uint32Array(BINS);
      let lx0 = Infinity, ly0 = Infinity, lz0 = Infinity, lx1 = -Infinity, ly1 = -Infinity, lz1 = -Infinity, lc = 0;
      for (let b = 0; b < BINS - 1; b++) {
        lc += binCount[b] as number;
        if (binCount[b]) {
          lx0 = Math.min(lx0, binLo[b * 3] as number); ly0 = Math.min(ly0, binLo[b * 3 + 1] as number); lz0 = Math.min(lz0, binLo[b * 3 + 2] as number);
          lx1 = Math.max(lx1, binHi[b * 3] as number); ly1 = Math.max(ly1, binHi[b * 3 + 1] as number); lz1 = Math.max(lz1, binHi[b * 3 + 2] as number);
        }
        leftArea[b] = lc ? area(lx0, ly0, lz0, lx1, ly1, lz1) : 0;
        leftCount[b] = lc;
      }
      let rx0 = Infinity, ry0 = Infinity, rz0 = Infinity, rx1 = -Infinity, ry1 = -Infinity, rz1 = -Infinity, rc = 0;
      for (let b = BINS - 1; b > 0; b--) {
        rc += binCount[b] as number;
        if (binCount[b]) {
          rx0 = Math.min(rx0, binLo[b * 3] as number); ry0 = Math.min(ry0, binLo[b * 3 + 1] as number); rz0 = Math.min(rz0, binLo[b * 3 + 2] as number);
          rx1 = Math.max(rx1, binHi[b * 3] as number); ry1 = Math.max(ry1, binHi[b * 3 + 1] as number); rz1 = Math.max(rz1, binHi[b * 3 + 2] as number);
        }
        const l = leftCount[b - 1] as number;
        if (!l || !rc) continue;
        const cost = (leftArea[b - 1] as number) * l + (rc ? area(rx0, ry0, rz0, rx1, ry1, rz1) : 0) * rc;
        if (cost < bestCost) { bestCost = cost; bestAxis = axis; bestSplit = b; }
      }
    }
    let mid = start;
    if (bestAxis >= 0) {
      const e = ext[bestAxis] as number;
      const b0 = base[bestAxis] as number;
      let i = start, j = end - 1;
      while (i <= j) {
        const t = order[i] as number;
        const b = Math.min(BINS - 1, Math.floor(((cen[t * 3 + bestAxis] as number) - b0) / e * BINS));
        if (b < bestSplit) i++;
        else { order[i] = order[j] as number; order[j] = t; j--; }
      }
      mid = i;
    }
    if (mid === start || mid === end) mid = (start + end) >> 1;
    const left = used;
    used += 2;
    nodes[o + 3] = 0;
    nodes[o + 7] = left;
    stack.push([left, start, mid], [left + 1, mid, end]);
  }
  const tris = new Float32Array(rowsFor(Math.max(1, n) * 6) * TEX_W * 4);
  for (let i = 0; i < n; i++) {
    const t = order[i] as number;
    const o = i * 24;
    for (let v = 0; v < 3; v++) {
      for (let k = 0; k < 3; k++) {
        tris[o + v * 4 + k] = positions[t * 9 + v * 3 + k] as number;
        tris[o + 12 + v * 4 + k] = normals[t * 9 + v * 3 + k] as number;
      }
    }
    tris[o + 3] = materials[t] as number;
    tris[o + 7] = places[t] as number;
  }
  return { nodes, nodeRows: rowsFor(maxNodes * 2), tris, triRows: rowsFor(Math.max(1, n) * 6), triangles: n };
}
