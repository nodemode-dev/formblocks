import * as THREE from 'three';
import type { ColourTable } from './colours';

export const FINISH = 'fbFinish';

export function finishAttribute(codes: ArrayLike<number>, triangles: number, placement: number, table: ColourTable): THREE.BufferAttribute | null {
  let out: Uint8Array | null = null;
  for (let t = 0; t < triangles; t++) {
    const f = table.finishOf(codes[t] ?? 16, placement);
    if (!f) continue;
    out ??= new Uint8Array(triangles * 3);
    out[t * 3] = out[t * 3 + 1] = out[t * 3 + 2] = f;
  }
  return out ? new THREE.BufferAttribute(out, 1) : null;
}
