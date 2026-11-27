import * as THREE from 'three';

export function sceneMatrix(given: number[] | undefined, out: THREE.Matrix4): THREE.Matrix4 {
  return given && given.length === 16 ? out.fromArray(given).transpose() : out.identity();
}

export function scenePose(position: number[], rotation: number[], out: THREE.Matrix4): THREE.Matrix4 {
  const [x = 0, y = 0, z = 0] = position;
  const [a = 1, b = 0, c = 0, d = 0, e = 1, f = 0, g = 0, h = 0, i = 1] = rotation;
  return out.set(a, b, c, x, d, e, f, y, g, h, i, z, 0, 0, 0, 1);
}
