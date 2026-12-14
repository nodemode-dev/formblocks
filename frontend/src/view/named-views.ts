import * as THREE from 'three';
import type { ViewName } from './doc-types';

export interface ViewAim {
  from: THREE.Vector3;
  up: THREE.Vector3;
}

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

const AIMS: Record<ViewName, ViewAim> = {
  front: { from: v(0, 0, 1), up: v(0, 1, 0) },
  back: { from: v(0, 0, -1), up: v(0, 1, 0) },
  left: { from: v(-1, 0, 0), up: v(0, 1, 0) },
  right: { from: v(1, 0, 0), up: v(0, 1, 0) },
  top: { from: v(0, 1, 0), up: v(0, 0, -1) },
  bottom: { from: v(0, -1, 0), up: v(0, 0, -1) },
  iso: { from: v(-1, 0.85, 1), up: v(0, 1, 0) },
  isoBack: { from: v(1, 0.85, -1), up: v(0, 1, 0) },
};

export function aimOf(name: ViewName): ViewAim {
  const aim = AIMS[name] ?? AIMS.iso;
  return { from: aim.from.clone().normalize(), up: aim.up.clone() };
}
