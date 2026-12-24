import * as THREE from 'three';

const EDGE_PX = 14;
const LEAST_PX = 64;
const HALVINGS = 9;

const at = new THREE.Vector3();
const tip = new THREE.Vector3();

export interface FitView { camera: THREE.Camera; width: number; height: number }

export function insideFactor(view: FitView, centre: THREE.Vector3, tips: ReadonlyArray<THREE.Vector3>): number {
  const { camera, width, height } = view;
  const edge = Math.min(EDGE_PX, width / 4, height / 4);
  const project = (p: THREE.Vector3): { x: number; y: number; inside: boolean } => {
    const v = at.copy(p).project(camera);
    const x = ((v.x + 1) / 2) * width;
    const y = ((1 - v.y) / 2) * height;
    return { x, y, inside: v.z < 1 && x >= edge && y >= edge && x <= width - edge && y <= height - edge };
  };
  const placed = (t: THREE.Vector3, factor: number): THREE.Vector3 => tip.copy(t).multiplyScalar(factor).add(centre);
  const fits = (factor: number): boolean => tips.every((t) => project(placed(t, factor)).inside);
  const c = project(centre);
  if (!c.inside || fits(1)) return 1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < HALVINGS; i++) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  const factor = low || high;
  const longest = Math.max(1, ...tips.map((t) => { const p = project(placed(t, factor)); return Math.hypot(p.x - c.x, p.y - c.y); }));
  return longest < LEAST_PX ? Math.min(1, (factor * LEAST_PX) / longest) : factor;
}
