import * as THREE from 'three';

const CORNERS = [[0, -1], [0, 1], [1, 1], [1, -1]] as const;
const TURN = [0, 1, 2, 0, 2, 3] as const;

/** How thick the edge lines are: `px` as the person set it, `scale` the drawing's own pixels to one of the view's. */
const pen = { px: { value: 1 }, scale: { value: 1 }, size: { value: new THREE.Vector2(1, 1) } };
const port = new THREE.Vector4();

export const WIDEST = 8;

export function setPen(px: number): void {
  pen.px.value = THREE.MathUtils.clamp(px, 0.5, WIDEST);
}

export function penNow(): number {
  return pen.px.value;
}

export function setPenScale(scale: number): void {
  pen.scale.value = Math.max(0.05, scale);
}

const vertex = (tint: string, fade: string): string => `
#include <common>
#include <color_pars_vertex>
attribute mat4 instanceMatrix;
attribute vec4 ${tint};
attribute vec3 segA;
attribute vec3 segB;
attribute vec2 corner;
uniform float penPx;
uniform float penScale;
uniform vec2 penSize;
#ifdef FB_KEEP
attribute vec3 ctlA;
attribute vec3 ctlB;
#endif
#ifdef FB_FADE
attribute float ${fade};
varying float vFbFade;
#endif
varying vec4 vFbTint;
float across(vec2 a, vec2 b) { return a.x * b.y - a.y * b.x; }
void main() {
  #include <color_vertex>
  vFbTint = ${tint};
  #ifdef FB_FADE
  vFbFade = ${fade};
  #endif
  mat4 toView = modelViewMatrix * instanceMatrix;
  vec4 a = toView * vec4(segA, 1.0);
  vec4 b = toView * vec4(segB, 1.0);
  #ifdef FB_KEEP
  vec4 k0 = projectionMatrix * toView * vec4(ctlA, 1.0);
  vec4 k1 = projectionMatrix * toView * vec4(ctlB, 1.0);
  vec4 ka = projectionMatrix * a;
  vec4 kb = projectionMatrix * b;
  vec2 from = ka.xy / ka.w;
  vec2 along = kb.xy / kb.w - from;
  if (across(along, k0.xy / k0.w - from) * across(along, k1.xy / k1.w - from) < 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  #endif
  if (projectionMatrix[2][3] == -1.0) {
    float near = 0.5 * projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
    if (a.z > -near && b.z < -near) a.xyz = mix(a.xyz, b.xyz, (a.z + near) / (a.z - b.z));
    else if (b.z > -near && a.z < -near) b.xyz = mix(b.xyz, a.xyz, (b.z + near) / (b.z - a.z));
  }
  vec4 ca = projectionMatrix * a;
  vec4 cb = projectionMatrix * b;
  vec2 half2 = penSize * 0.5;
  vec2 way = cb.xy / cb.w * half2 - ca.xy / ca.w * half2;
  float len = length(way);
  way = len > 1e-4 ? way / len : vec2(1.0, 0.0);
  float thick = max(penPx * penScale, 1.0) * 0.5;
  vec4 view = corner.x < 0.5 ? a : b;
  vec4 clip = corner.x < 0.5 ? ca : cb;
  vec2 shift = vec2(-way.y, way.x) * corner.y * thick + way * (corner.x * 2.0 - 1.0) * thick * 0.7;
  float unit = 2.0 * clip.w / (projectionMatrix[1][1] * penSize.y);
  vec4 pulled = projectionMatrix * vec4(view.xy, view.z + unit * thick * 1.5, 1.0);
  clip.xy += shift / half2 * clip.w;
  clip.z = pulled.z / pulled.w * clip.w;
  gl_Position = clip;
}
`;

const fragment = `
#include <common>
#include <color_pars_fragment>
uniform vec4 fbEdge;
uniform float fbLight;
varying vec4 vFbTint;
#ifdef FB_FADE
varying float vFbFade;
#endif
void main() {
  gl_FragColor = vec4(mix(mix(vColor.rgb, fbEdge.rgb, fbEdge.a) * fbLight, vFbTint.rgb, vFbTint.a), 1.0);
  #ifdef FB_FADE
  gl_FragColor.a = vFbFade;
  #endif
  #ifdef FB_OUTLINE
  gl_FragColor = vFbTint;
  #endif
  #include <colorspace_fragment>
}
`;

export interface WideInks { fbEdge: { value: THREE.Vector4 }; fbLight: { value: number } }

/** Edge lines as strips a set number of pixels wide. WebGL draws its own lines one pixel wide whatever is asked. */
export function wideMaterial(names: { tint: string; fade: string }, inks: WideInks, seen: 'whole' | 'fade' | 'outline', optional: boolean): THREE.ShaderMaterial {
  const defines: Record<string, string> = seen === 'fade' ? { FB_FADE: '' } : seen === 'outline' ? { FB_OUTLINE: '' } : {};
  if (optional) defines.FB_KEEP = '';
  return new THREE.ShaderMaterial({
    vertexShader: vertex(names.tint, names.fade),
    fragmentShader: fragment,
    vertexColors: true,
    uniforms: { ...inks, penPx: pen.px, penScale: pen.scale, penSize: pen.size },
    defines,
    side: THREE.DoubleSide,
    transparent: seen !== 'whole',
    depthWrite: seen === 'whole',
  });
}

/** The strips for the same segments as a geometry of thin lines, two points to a segment. */
export function wideGeometry(thin: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const ends = thin.getAttribute('position');
  const colours = thin.getAttribute('color');
  const controls = [thin.getAttribute('ctlA'), thin.getAttribute('ctlB')];
  const count = Math.floor(ends.count / 2);
  const made: Record<string, Float32Array<ArrayBuffer>> = { segA: new Float32Array(count * 12), segB: new Float32Array(count * 12) };
  if (controls[0]) Object.assign(made, { ctlA: new Float32Array(count * 12), ctlB: new Float32Array(count * 12) });
  const corner = new Float32Array(count * 8);
  const rgba = new Float32Array(count * 16);
  const index = new Uint32Array(count * 6);
  const put = (into: Float32Array | undefined, at: number, from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined, i: number): void => {
    if (!into || !from) return;
    into[at] = from.getX(i);
    into[at + 1] = from.getY(i);
    into[at + 2] = from.getZ(i);
  };
  for (let s = 0; s < count; s++) {
    CORNERS.forEach(([end, side], c) => {
      const v = s * 4 + c;
      put(made.segA, v * 3, ends, s * 2);
      put(made.segB, v * 3, ends, s * 2 + 1);
      put(made.ctlA, v * 3, controls[0], s * 2);
      put(made.ctlB, v * 3, controls[1], s * 2);
      corner[v * 2] = end;
      corner[v * 2 + 1] = side;
      rgba.set([colours.getX(s * 2), colours.getY(s * 2), colours.getZ(s * 2), 1], v * 4);
    });
    TURN.forEach((t, i) => { index[s * 6 + i] = s * 4 + t; });
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  for (const [name, values] of Object.entries(made)) geometry.setAttribute(name, new THREE.BufferAttribute(values, 3));
  geometry.setAttribute('position', geometry.getAttribute('segA'));
  geometry.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  geometry.boundingBox = thin.boundingBox;
  geometry.boundingSphere = thin.boundingSphere;
  return geometry;
}

export function wideMesh(thin: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(wideGeometry(thin), material);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.userData.strip = true;
  mesh.onBeforeRender = (renderer) => {
    renderer.getCurrentViewport(port);
    if (pen.size.value.x === port.z && pen.size.value.y === port.w) return;
    pen.size.value.set(port.z, port.w);
    (mesh.material as THREE.ShaderMaterial).uniformsNeedUpdate = true;
  };
  return mesh;
}
