import * as THREE from 'three';

export interface Rig {
  group: THREE.Group;
  key: THREE.DirectionalLight;
  aim(camera: THREE.Camera, target: THREE.Vector3): void;
}

export function makeLights(): Rig {
  const group = new THREE.Group();
  group.name = 'lights';
  const sky = new THREE.HemisphereLight();
  sky.intensity = 1.7;
  const key = new THREE.DirectionalLight();
  key.intensity = 1.6;
  const fill = new THREE.DirectionalLight();
  fill.intensity = 0.35;
  fill.position.set(0.6, -0.4, -1);
  group.add(sky, key, key.target, fill);
  const offset = new THREE.Vector3();
  return {
    group,
    key,
    aim(camera, target) {
      offset.set(-0.35, 0.8, 0.45).applyQuaternion(camera.quaternion);
      offset.y = Math.abs(offset.y) + 0.4;
      key.position.copy(target).add(offset);
      key.target.position.copy(target);
      key.target.updateMatrixWorld();
      key.updateMatrixWorld();
    },
  };
}
