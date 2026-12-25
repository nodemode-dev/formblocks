import * as THREE from 'three';

export interface Rig {
  group: THREE.Group;
  key: THREE.DirectionalLight;
  aim(camera: THREE.Camera, target: THREE.Vector3): void;
  preset(name: LightPreset, strength?: number): void;
  readonly flat: boolean;
  scale(studio: number, ambient: number): void;
}

export type LightPreset = 'studio' | 'bright' | 'dramatic' | 'flat';

const PRESETS: Record<LightPreset, { sky: number; key: number; fill: number; ground: number }> = {
  studio: { sky: 1.7, key: 1.6, fill: 0.35, ground: 0xffffff },
  bright: { sky: 2.3, key: 1.3, fill: 0.6, ground: 0xffffff },
  dramatic: { sky: 0.7, key: 2.8, fill: 0.1, ground: 0x333333 },
  flat: { sky: 3.1, key: 0, fill: 0, ground: 0xffffff },
};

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
  let named: LightPreset = 'studio';
  let power = 1;
  let studio = 1;
  let ambient = 1;
  const apply = (): void => {
    const p = PRESETS[named];
    const plain = named === 'flat';
    const lamps = plain ? 1 : studio;
    sky.intensity = p.sky * power * (plain ? 1 : ambient);
    sky.groundColor.setHex(p.ground);
    key.intensity = p.key * power * lamps;
    fill.intensity = p.fill * power * lamps;
    key.visible = fill.visible = lamps > 0;
  };
  return {
    group,
    key,
    get flat() { return named === 'flat'; },
    preset(name, strength = 1) {
      named = name;
      power = strength;
      apply();
    },
    scale(lamps, around) {
      if (lamps === studio && around === ambient) return;
      studio = lamps;
      ambient = around;
      apply();
    },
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
