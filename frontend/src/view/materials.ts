import * as THREE from 'three';

export const FACE_TINT = 'faceTint';
export const LINE_TINT = 'lineTint';

function tinted<M extends THREE.Material>(material: M, attribute: string): M {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 ${attribute};\nvarying vec4 vFbTint;`)
      .replace('#include <color_vertex>', `#include <color_vertex>\nvFbTint = ${attribute};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFbTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vFbTint.rgb, vFbTint.a);');
  };
  material.customProgramCacheKey = () => `fb-${attribute}`;
  return material;
}

function face(side: THREE.Side, clear: boolean, opacity = 1): THREE.MeshPhongMaterial {
  const m = new THREE.MeshPhongMaterial({
    vertexColors: true,
    side,
    shininess: 36,
    transparent: clear || opacity < 1,
    opacity,
    depthWrite: !(clear || opacity < 1),
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  return tinted(m, FACE_TINT);
}

function line(opacity = 1): THREE.LineBasicMaterial {
  const m = new THREE.LineBasicMaterial({ vertexColors: true, transparent: opacity < 1, opacity });
  m.defines = { USE_INSTANCING: '' };
  return tinted(m, LINE_TINT);
}

export interface FaceSet {
  solid: THREE.MeshPhongMaterial;
  solidTwo: THREE.MeshPhongMaterial;
  clear: THREE.MeshPhongMaterial;
  clearTwo: THREE.MeshPhongMaterial;
}

export class Materials {
  readonly faces: FaceSet = {
    solid: face(THREE.FrontSide, false),
    solidTwo: face(THREE.DoubleSide, false),
    clear: face(THREE.FrontSide, true),
    clearTwo: face(THREE.DoubleSide, true),
  };
  readonly ghostFaces: FaceSet = {
    solid: face(THREE.FrontSide, false, 0.5),
    solidTwo: face(THREE.DoubleSide, false, 0.5),
    clear: face(THREE.FrontSide, true, 0.35),
    clearTwo: face(THREE.DoubleSide, true, 0.35),
  };
  readonly lines = line();
  readonly ghostLines = line();

  faceList(set: FaceSet): THREE.Material[] {
    return [set.solid, set.solidTwo, set.clear, set.clearTwo];
  }

  dispose(): void {
    for (const set of [this.faces, this.ghostFaces]) for (const m of this.faceList(set)) m.dispose();
    this.lines.dispose();
    this.ghostLines.dispose();
  }
}
