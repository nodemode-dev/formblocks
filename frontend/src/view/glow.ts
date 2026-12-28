import * as THREE from 'three';
import type { ColourTable, Rgba } from './colours';

export const GLOW = 'fbGlow';

/** How brightly each corner shines, 0 to 1: the part's own glow or its colour's, whichever is more. Null when nothing does. */
export function glowAttribute(codes: ArrayLike<number>, triangles: number, placement: number, table: ColourTable, own: number): THREE.BufferAttribute | null {
  let out: Uint8Array | null = null;
  for (let t = 0; t < triangles; t++) {
    const level = Math.round(Math.max(own, table.glowOf(codes[t] ?? 16, placement)) * 255);
    if (!level) continue;
    out ??= new Uint8Array(triangles * 3);
    out[t * 3] = out[t * 3 + 1] = out[t * 3 + 2] = level;
  }
  return out ? new THREE.BufferAttribute(out, 1, true) : null;
}

/** The part's own colour at full strength, before the wash of a selection, so a glowing blue brick stays blue while it is chosen. */
const OWN = 'vColor.rgb / max(max(vColor.r, max(vColor.g, vColor.b)), 0.35)';

interface Shader { vertexShader: string; fragmentShader: string }

function carry(shader: Shader): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute float ${GLOW};\nvarying float vFbGlow;`)
    .replace('#include <color_vertex>', `#include <color_vertex>\nvFbGlow = ${GLOW};`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vFbGlow;')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a = mix(diffuseColor.a, 1.0, vFbGlow * 0.5);');
}

/** The plain view has no light range to spare, so a glowing face is drawn in its own colour, whitest where it faces the eye, whatever the lights do. */
export function glowPlain(shader: Shader): void {
  carry(shader);
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
if (vFbGlow > 0.0) {
  float fbFront = abs(dot(normalize(normal), normalize(vViewPosition)));
  vec3 fbHot = mix(mix(${OWN}, vec3(1.0), 0.03 + 0.24 * fbFront * fbFront), vFbTint.rgb, vFbTint.a);
  outgoingLight = mix(outgoingLight, max(outgoingLight, fbHot), vFbGlow);
}
#include <opaque_fragment>`);
}

const REAL_LIGHT = 2.6;

export function glowReal(shader: Shader): void {
  carry(shader);
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += mix(${OWN}, vFbTint.rgb, vFbTint.a) * vFbGlow * ${REAL_LIGHT.toFixed(1)};`);
}

export interface Halo {
  box: THREE.Box3;
  matrix: THREE.Matrix4;
  colour: Rgba;
  level: number;
}

const AT = 'haloAt';
const INK = 'haloInk';
const ROW_MOST = 8;
const REACH = 1.7;
const STRENGTH = 0.75;
/** Weaker glows get no halo: the library's milky colours have a trace of LUMINANCE and are not lamps. */
export const HALO_FROM = 0.2;

const vertex = `
attribute vec4 ${AT};
attribute vec4 ${INK};
varying vec4 vInk;
varying vec2 vAt;
void main() {
  vInk = ${INK};
  vAt = position.xy;
  vec4 c = modelViewMatrix * vec4(${AT}.xyz, 1.0);
  c.xy += position.xy * ${AT}.w;
  c.z -= ${AT}.w / ${REACH.toFixed(1)};
  gl_Position = projectionMatrix * c;
}
`;

const fragment = `
varying vec4 vInk;
varying vec2 vAt;
void main() {
  float fall = max(0.0, (exp(-3.5 * dot(vAt, vAt)) - exp(-3.5)) / (1.0 - exp(-3.5)));
  gl_FragColor = vec4(vInk.rgb, 1.0);
  #include <colorspace_fragment>
  float a = vInk.a * fall;
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}
`;

/** The shine around glowing parts: soft discs that face the eye from just behind each part, so no disc cuts through the part or its neighbours. */
export class Halos {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private room = 0;

  constructor() {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'halos';
    this.mesh.userData.shine = true;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = -1;
    this.mesh.visible = false;
  }

  set(halos: Halo[]): void {
    const rows: number[][] = [];
    const size = new THREE.Vector3();
    const middle = new THREE.Vector3();
    const at = new THREE.Vector3();
    for (const { box, matrix, colour, level } of halos) {
      box.getSize(size);
      box.getCenter(middle);
      const dims = size.toArray();
      const long = dims.indexOf(Math.max(...dims));
      const [low = 1, mid = 1, high = 1] = [...dims].sort((a, b) => a - b);
      const n = Math.max(1, Math.min(ROW_MOST, Math.round(high / Math.max(mid, 1))));
      const radius = (Math.hypot(low, mid, high / n) / 2) * REACH;
      const most = Math.max(colour.r, colour.g, colour.b, 0.35);
      for (let i = 0; i < n; i++) {
        at.copy(middle).setComponent(long, middle.getComponent(long) + ((i + 0.5) / n - 0.5) * high).applyMatrix4(matrix);
        rows.push([at.x, at.y, at.z, radius, colour.r / most, colour.g / most, colour.b / most, (level * STRENGTH) / Math.sqrt(n)]);
      }
    }
    const geometry = this.mesh.geometry;
    if (rows.length > this.room) {
      this.room = Math.max(8, rows.length * 2);
      for (const name of [AT, INK]) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(this.room * 4), 4).setUsage(THREE.DynamicDrawUsage));
      Reflect.deleteProperty(geometry, '_maxInstanceCount');
    }
    const spots = geometry.getAttribute(AT);
    const inks = geometry.getAttribute(INK);
    rows.forEach((row, i) => {
      spots.setXYZW(i, row[0] ?? 0, row[1] ?? 0, row[2] ?? 0, row[3] ?? 0);
      inks.setXYZW(i, row[4] ?? 0, row[5] ?? 0, row[6] ?? 0, row[7] ?? 0);
    });
    if (rows.length) spots.needsUpdate = inks.needsUpdate = true;
    geometry.instanceCount = rows.length;
    this.mesh.visible = rows.length > 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
