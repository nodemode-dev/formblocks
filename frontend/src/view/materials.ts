import * as THREE from 'three';

export const FACE_TINT = 'faceTint';
export const LINE_TINT = 'lineTint';

const edgeInk = { value: new THREE.Vector4(0, 0, 0, 0) };

export function setEdgeInk(colour: string | null): void {
  if (!colour) { edgeInk.value.w = 0; return; }
  const c = new THREE.Color(colour);
  edgeInk.value.set(c.r, c.g, c.b, 1);
}

function tinted<M extends THREE.Material>(material: M, attribute: string): M {
  const edge = attribute === LINE_TINT;
  material.onBeforeCompile = (shader) => {
    if (edge) shader.uniforms.fbEdge = edgeInk;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 ${attribute};\nvarying vec4 vFbTint;`)
      .replace('#include <color_vertex>', `#include <color_vertex>\nvFbTint = ${attribute};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vFbTint;${edge ? '\nuniform vec4 fbEdge;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${edge ? '\ndiffuseColor.rgb = mix(diffuseColor.rgb, fbEdge.rgb, fbEdge.a);' : ''}\ndiffuseColor.rgb = mix(diffuseColor.rgb, vFbTint.rgb, vFbTint.a);`);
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

const optionalVertex = `
#include <common>
#include <color_pars_vertex>
attribute mat4 instanceMatrix;
attribute vec4 ${LINE_TINT};
attribute vec3 segA;
attribute vec3 segB;
attribute vec3 ctlA;
attribute vec3 ctlB;
varying vec4 vFbTint;
varying float vKeep;
vec2 onScreen(mat4 m, vec3 p) {
  vec4 c = m * vec4(p, 1.0);
  return c.xy / c.w;
}
void main() {
  #include <color_vertex>
  vFbTint = ${LINE_TINT};
  mat4 m = projectionMatrix * (modelViewMatrix * instanceMatrix);
  vec2 a = onScreen(m, segA);
  vec2 d = onScreen(m, segB) - a;
  vec2 c0 = onScreen(m, ctlA) - a;
  vec2 c1 = onScreen(m, ctlB) - a;
  vKeep = (d.x * c0.y - d.y * c0.x) * (d.x * c1.y - d.y * c1.x) >= 0.0 ? 1.0 : 0.0;
  gl_Position = vKeep > 0.5 ? m * vec4(position, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const optionalFragment = `
#include <common>
#include <color_pars_fragment>
uniform vec4 fbEdge;
varying vec4 vFbTint;
varying float vKeep;
void main() {
  if (vKeep < 0.5) discard;
  gl_FragColor = vec4(mix(mix(vColor.rgb, fbEdge.rgb, fbEdge.a), vFbTint.rgb, vFbTint.a), 1.0);
  #include <colorspace_fragment>
}
`;

function optional(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: optionalVertex, fragmentShader: optionalFragment, vertexColors: true, uniforms: { fbEdge: edgeInk } });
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
  readonly optional = optional();
  readonly ghostOptional = optional();

  faceList(set: FaceSet): THREE.Material[] {
    return [set.solid, set.solidTwo, set.clear, set.clearTwo];
  }

  setLook(show: boolean, see: number): void {
    for (const m of [this.faces.solid, this.faces.solidTwo]) {
      const clear = see < 1;
      if (m.transparent !== clear) m.needsUpdate = true;
      m.transparent = clear;
      m.opacity = see;
      m.depthWrite = !clear;
      m.visible = show;
    }
    for (const m of [this.faces.clear, this.faces.clearTwo]) {
      m.opacity = Math.min(1, see);
      m.visible = show;
    }
  }

  dispose(): void {
    for (const set of [this.faces, this.ghostFaces]) for (const m of this.faceList(set)) m.dispose();
    this.lines.dispose();
    this.ghostLines.dispose();
    this.optional.dispose();
    this.ghostOptional.dispose();
  }
}
