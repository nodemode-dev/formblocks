import * as THREE from 'three';

export interface Rig {
  group: THREE.Group;
  key: THREE.DirectionalLight;
  aim(camera: THREE.Camera, target: THREE.Vector3): void;
  preset(name: LightPreset, strength?: number): void;
  readonly flat: boolean;
  /** Whether an environment lights the model in the studio's place. */
  readonly surrounded: boolean;
  scale(studio: number, ambient: number): void;
  surround(around: Around | null): void;
}

/** The light of an environment as a rig can give it: what comes from above, from below and from its brightest place. */
export interface Around { up: THREE.Color; down: THREE.Color; dir: THREE.Vector3; colour: THREE.Color; power: number; level: number }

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
  let around: Around | null = null;
  const apply = (): void => {
    const p = PRESETS[named];
    const plain = named === 'flat';
    if (around && !plain) {
      const most = Math.max(around.up.r, around.up.g, around.up.b, around.down.r, around.down.g, around.down.b, 1e-6);
      sky.color.copy(around.up).multiplyScalar(1 / most);
      sky.groundColor.copy(around.down).multiplyScalar(1 / most);
      sky.intensity = most * around.level * power;
      key.color.copy(around.colour);
      key.intensity = around.power * around.level * power;
      key.visible = true;
      fill.visible = false;
      return;
    }
    sky.color.setHex(0xffffff);
    key.color.setHex(0xffffff);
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
    get surrounded() { return around !== null && named !== 'flat'; },
    surround(next) {
      if (!next && !around) return;
      around = next;
      apply();
    },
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
      if (around && named !== 'flat') offset.copy(around.dir);
      key.position.copy(target).add(offset);
      key.target.position.copy(target);
      key.target.updateMatrixWorld();
      key.updateMatrixWorld();
    },
  };
}
