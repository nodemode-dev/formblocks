const GRID = 100;
const CREASE = Math.cos((60 * Math.PI) / 180);

function keyOf(p: Float32Array, at: number): string {
  return `${Math.round((p[at] ?? 0) * GRID)},${Math.round((p[at + 1] ?? 0) * GRID)},${Math.round((p[at + 2] ?? 0) * GRID)}`;
}

function find(parent: Int32Array, a: number): number {
  let r = a;
  while (parent[r] !== r) r = parent[r] ?? r;
  let n = a;
  while (parent[n] !== r) {
    const next = parent[n] ?? r;
    parent[n] = r;
    n = next;
  }
  return r;
}

export function smoothNormals(positions: Float32Array, flat: Float32Array, edges: Float32Array): Float32Array {
  const corners = positions.length / 3;
  const triangles = corners / 3;
  const ids = new Map<string, number>();
  const vertex = new Int32Array(corners);
  for (let c = 0; c < corners; c++) {
    const k = keyOf(positions, c * 3);
    let id = ids.get(k);
    if (id === undefined) {
      id = ids.size;
      ids.set(k, id);
    }
    vertex[c] = id;
  }
  const hard = new Set<number>();
  const pair = (a: number, b: number): number => (a < b ? a * 4194304 + b : b * 4194304 + a);
  for (let s = 0; s + 5 < edges.length; s += 6) {
    const a = ids.get(keyOf(edges, s));
    const b = ids.get(keyOf(edges, s + 3));
    if (a !== undefined && b !== undefined && a !== b) hard.add(pair(a, b));
  }
  const area = new Float32Array(triangles);
  for (let t = 0; t < triangles; t++) {
    const o = t * 9;
    const ux = (positions[o + 3] ?? 0) - (positions[o] ?? 0), uy = (positions[o + 4] ?? 0) - (positions[o + 1] ?? 0), uz = (positions[o + 5] ?? 0) - (positions[o + 2] ?? 0);
    const vx = (positions[o + 6] ?? 0) - (positions[o] ?? 0), vy = (positions[o + 7] ?? 0) - (positions[o + 1] ?? 0), vz = (positions[o + 8] ?? 0) - (positions[o + 2] ?? 0);
    area[t] = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  const count = new Int32Array(ids.size + 1);
  for (let c = 0; c < corners; c++) count[(vertex[c] ?? 0) + 1]++;
  for (let v = 0; v < ids.size; v++) count[v + 1] = (count[v + 1] ?? 0) + (count[v] ?? 0);
  const fill = count.slice(0, ids.size);
  const around = new Int32Array(corners);
  for (let c = 0; c < corners; c++) around[fill[vertex[c] ?? 0]++] = c;
  const out = new Float32Array(flat.length);
  const parent = new Int32Array(corners);
  const sum = new Float64Array(corners * 3);
  const dot = (a: number, b: number): number => (flat[a * 9] ?? 0) * (flat[b * 9] ?? 0) + (flat[a * 9 + 1] ?? 0) * (flat[b * 9 + 1] ?? 0) + (flat[a * 9 + 2] ?? 0) * (flat[b * 9 + 2] ?? 0);
  for (let v = 0; v < ids.size; v++) {
    const from = count[v] ?? 0, to = count[v + 1] ?? 0;
    for (let i = from; i < to; i++) parent[around[i] ?? 0] = around[i] ?? 0;
    for (let i = from; i < to; i++) {
      const ci = around[i] ?? 0, ti = (ci / 3) | 0;
      for (let j = i + 1; j < to; j++) {
        const cj = around[j] ?? 0, tj = (cj / 3) | 0;
        if (ti === tj || dot(ti, tj) < CREASE) continue;
        let shared = -1;
        for (let a = 0; a < 3 && shared < 0; a++) {
          const w = vertex[ti * 3 + a] ?? -1;
          if (w === v) continue;
          for (let b = 0; b < 3; b++) if ((vertex[tj * 3 + b] ?? -2) === w) { shared = w; break; }
        }
        if (shared < 0 || hard.has(pair(v, shared))) continue;
        parent[find(parent, ci)] = find(parent, cj);
      }
    }
    for (let i = from; i < to; i++) {
      const c = around[i] ?? 0, t = (c / 3) | 0, r = find(parent, c), w = area[t] ?? 0;
      sum[r * 3] = (sum[r * 3] ?? 0) + (flat[t * 9] ?? 0) * w;
      sum[r * 3 + 1] = (sum[r * 3 + 1] ?? 0) + (flat[t * 9 + 1] ?? 0) * w;
      sum[r * 3 + 2] = (sum[r * 3 + 2] ?? 0) + (flat[t * 9 + 2] ?? 0) * w;
    }
    for (let i = from; i < to; i++) {
      const c = around[i] ?? 0, r = find(parent, c), t = (c / 3) | 0;
      const x = sum[r * 3] ?? 0, y = sum[r * 3 + 1] ?? 0, z = sum[r * 3 + 2] ?? 0;
      const len = Math.hypot(x, y, z);
      if (len > 1e-9) {
        out[c * 3] = x / len;
        out[c * 3 + 1] = y / len;
        out[c * 3 + 2] = z / len;
      } else {
        out[c * 3] = flat[t * 9] ?? 0;
        out[c * 3 + 1] = flat[t * 9 + 1] ?? 0;
        out[c * 3 + 2] = flat[t * 9 + 2] ?? 0;
      }
    }
    for (let i = from; i < to; i++) {
      const r = around[i] ?? 0;
      sum[r * 3] = 0;
      sum[r * 3 + 1] = 0;
      sum[r * 3 + 2] = 0;
    }
  }
  return out;
}
