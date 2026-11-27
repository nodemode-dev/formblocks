import * as THREE from 'three';

export function sceneMatrix(position: number[], rotation: number[], given: number[] | undefined, out: THREE.Matrix4): THREE.Matrix4 {
  if (given && given.length === 16) return out.fromArray(given).transpose();
  const [x = 0, y = 0, z = 0] = position;
  const [a = 1, b = 0, c = 0, d = 0, e = 1, f = 0, g = 0, h = 0, i = 1] = rotation;
  return out.set(
    a, -b, -c, x,
    -d, e, f, -y,
    -g, h, i, -z,
    0, 0, 0, 1,
  );
}
