import * as THREE from 'three';
import type { Batch } from './batch';

export interface Hit {
  id: string;
  key: string;
  point: THREE.Vector3;
  distance: number;
}

interface Candidate {
  entry: number;
  batch: Batch;
  slot: number;
}

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const hitLocal = new THREE.Vector3();
const hitWorld = new THREE.Vector3();
const local = new THREE.Ray();
const world = new THREE.Matrix4();
const inverse = new THREE.Matrix4();
const spare: Candidate[] = [];
const candidates: Candidate[] = [];
const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const nearer =(x: Candidate, y: Candidate): number => x.entry - y.entry;

function aim(ray: THREE.Ray, batch: Batch, slot: number): void {
  batch.matrixAt(slot, world);
  inverse.copy(world).invert();
  local.copy(ray).applyMatrix4(inverse);
}

export function pickRay(ray: THREE.Ray, batches: Iterable<Batch>, pickOf: (key: string) => string | null): Hit | null {
  candidates.length = 0;
  for (const batch of batches) {
    const shape = batch.shape;
    if (!shape) continue;
    for (let slot = 0; slot < batch.count; slot++) {
      const key = batch.owners[slot] ?? '';
      if (!pickOf(key)) continue;
      aim(ray, batch, slot);
      if (!local.intersectBox(shape.box, hitLocal)) continue;
      const entry = hitWorld.copy(hitLocal).applyMatrix4(world).distanceTo(ray.origin);
      const held = spare[candidates.length] ?? (spare[candidates.length] = { entry, batch, slot });
      held.entry = entry;
      held.batch = batch;
      held.slot = slot;
      candidates.push(held);
    }
  }
  candidates.sort(nearer);
  let best: Hit | null = null;
  for (const cand of candidates) {
    if (best && cand.entry > best.distance) break;
    const shape = cand.batch.shape;
    if (!shape) continue;
    aim(ray, cand.batch, cand.slot);
    const p = shape.positions;
    for (let t = 0; t < shape.triangles; t++) {
      const o = t * 9;
      a.set(p[o] ?? 0, p[o + 1] ?? 0, p[o + 2] ?? 0);
      b.set(p[o + 3] ?? 0, p[o + 4] ?? 0, p[o + 5] ?? 0);
      c.set(p[o + 6] ?? 0, p[o + 7] ?? 0, p[o + 8] ?? 0);
      if (!local.intersectTriangle(a, b, c, false, hitLocal)) continue;
      hitWorld.copy(hitLocal).applyMatrix4(world);
      const distance = hitWorld.distanceTo(ray.origin);
      if (best && distance >= best.distance) continue;
      const key = cand.batch.owners[cand.slot] ?? '';
      best = { id: pickOf(key) ?? '', key, point: hitWorld.clone(), distance };
    }
  }
  return best;
}

export function groundHit(ray: THREE.Ray): THREE.Vector3 | null {
  return ray.intersectPlane(GROUND, new THREE.Vector3());
}

export interface ScreenRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const corner = new THREE.Vector3();

export function pickBox(
  rect: ScreenRect,
  whollyInside: boolean,
  batches: Iterable<Batch>,
  pickOf: (key: string) => string | null,
  camera: THREE.Camera,
  width: number,
  height: number,
): string[] {
  const found = new Set<string>();
  const outside = new Set<string>();
  const world = new THREE.Matrix4();
  for (const batch of batches) {
    const shape = batch.shape;
    if (!shape) continue;
    for (let slot = 0; slot < batch.count; slot++) {
      const id = pickOf(batch.owners[slot] ?? '');
      if (!id) continue;
      batch.matrixAt(slot, world);
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let behind = false;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? shape.box.max.x : shape.box.min.x, i & 2 ? shape.box.max.y : shape.box.min.y, i & 4 ? shape.box.max.z : shape.box.min.z);
        corner.applyMatrix4(world).project(camera);
        if (corner.z > 1) behind = true;
        const sx = ((corner.x + 1) / 2) * width;
        const sy = ((1 - corner.y) / 2) * height;
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
      const inside = !behind && minX >= rect.x0 && maxX <= rect.x1 && minY >= rect.y0 && maxY <= rect.y1;
      const touches = !behind && maxX >= rect.x0 && minX <= rect.x1 && maxY >= rect.y0 && minY <= rect.y1;
      if (whollyInside) {
        if (!inside) outside.add(id);
        else found.add(id);
      } else if (touches) found.add(id);
    }
  }
  return [...found].filter((id) => !outside.has(id));
}
