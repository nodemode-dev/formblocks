import * as THREE from 'three';
import type { ColourTable, Rgba } from './colours';

export const GLOW = 'fbGlow';
export const INK = 'fbInk';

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

/** A glow's own colour for every corner of a part. Without it a corner reads 0, 0, 0, 1, and the 1 says: the colour of the part. */
export function inkAttribute(ink: string, triangles: number): THREE.BufferAttribute | null {
  if (!ink) return null;
  const c = new THREE.Color(ink);
  const out = new Float32Array(triangles * 12);
  for (let i = 0; i < out.length; i += 4) out.set([c.r, c.g, c.b, 0], i);
  return new THREE.BufferAttribute(out, 4);
}

/** The scene's own word on every glow at once: how strong the glow is, how strong its halo and how far that reaches, 1 for as usual. */
export const shine = { glow: { value: 1 }, halo: { value: 1 }, reach: { value: 1 } };

/** The colour a face glows in at full strength, before the wash of a selection, so a glowing blue brick stays blue while it is chosen. */
const HUE = `
vec3 fbHue() {
  vec3 c = vFbInk.a < 0.5 ? vFbInk.rgb : fbOwn;
  return c / max(max(c.r, max(c.g, c.b)), 0.35);
}`;

interface Shader { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }

function carry(shader: Shader): void {
  shader.uniforms['fbGlowAll'] = shine.glow;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute float ${GLOW};\nattribute vec4 ${INK};\nvarying float vFbGlow;\nvarying vec4 vFbInk;`)
    .replace('#include <color_vertex>', `#include <color_vertex>\nvFbGlow = ${GLOW};\nvFbInk = ${INK};`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying float vFbGlow;\nvarying vec4 vFbInk;\nuniform float fbGlowAll;\nvec3 fbOwn;\nfloat fbShine;${HUE}`)
    .replace('#include <color_fragment>', 'fbOwn = vColor.rgb;\nfbShine = vFbGlow;\n#include <color_fragment>\ndiffuseColor.a = mix(diffuseColor.a, 1.0, fbShine * 0.5);');
}

/** The plain view has no light range to spare, so a glowing face is drawn in its own colour, whitest where it faces the eye, whatever the lights do. */
export function glowPlain(shader: Shader): void {
  carry(shader);
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
if (fbShine > 0.0) {
  float fbFront = abs(dot(normalize(normal), normalize(vViewPosition)));
  float fbLevel = fbShine * fbGlowAll;
  float fbOver = 1.0 - exp(-0.22 * max(fbLevel - 1.0, 0.0));
  vec3 fbHot = mix(mix(fbHue(), vec3(1.0), min(0.03 + 0.24 * fbFront * fbFront + fbOver, 0.92)), vFbTint.rgb, vFbTint.a);
  outgoingLight = mix(outgoingLight, max(outgoingLight, fbHot), min(fbLevel, 1.0));
}
#include <opaque_fragment>`);
}

const REAL_LIGHT = 2.6;

export function glowReal(shader: Shader): void {
  carry(shader);
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += mix(fbHue(), vFbTint.rgb, vFbTint.a) * fbShine * fbGlowAll * ${REAL_LIGHT.toFixed(1)};`);
}

export interface Halo {
  box: THREE.Box3;
  matrix: THREE.Matrix4;
  colour: Rgba;
  level: number;
}

const AT = 'haloAt';
const TINT = 'haloInk';
const ROW_MOST = 8;
const REACH = 1.7;
const STRENGTH = 0.75;
/** Weaker glows get no halo: the library's milky colours have a trace of LUMINANCE and are not lamps. */
export const HALO_FROM = 0.2;

const vertex = `
attribute vec4 ${AT};
attribute vec4 ${TINT};
uniform float haloReach;
varying vec4 vInk;
varying vec2 vAt;
varying vec2 vDeep;
void main() {
  vInk = ${TINT};
  vAt = position.xy;
  vec4 c = modelViewMatrix * vec4(${AT}.xyz, 1.0);
  c.xy += position.xy * ${AT}.w * haloReach;
  vDeep = vec2(c.z, ${AT}.w / ${REACH.toFixed(1)});
  gl_Position = projectionMatrix * c;
}
`;

const fragment = `
uniform float haloAll;
uniform sampler2D haloDeep;
uniform mat4 haloUnproject;
uniform vec4 haloView;
varying vec4 vInk;
varying vec2 vAt;
varying vec2 vDeep;
void main() {
  vec2 at = (gl_FragCoord.xy - haloView.xy) / haloView.zw;
  vec4 seen = haloUnproject * vec4(vec3(at, texture2D(haloDeep, at).x) * 2.0 - 1.0, 1.0);
  float behind = smoothstep(vDeep.y * 0.4, vDeep.y * 2.6, vDeep.x - seen.z / seen.w);
  float fall = behind * max(0.0, (exp(-3.5 * dot(vAt, vAt)) - exp(-3.5)) / (1.0 - exp(-3.5)));
  gl_FragColor = vec4(vInk.rgb, 1.0);
  #include <colorspace_fragment>
  float a = min(vInk.a * haloAll, 1.0) * fall;
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}
`;

/** The shine around glowing parts: soft discs that face the eye. What stands near is read from a depth picture taken just before, so a disc fades over it and is never cut off by it. */
export class Halos {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** What else a halo can meet beside the model, such as the floor. */
  meets: THREE.Object3D[] = [];
  private room = 0;
  private deep: THREE.WebGLRenderTarget | null = null;
  private readonly shapes = new THREE.Scene();
  private readonly size = new THREE.Vector4();

  constructor() {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, depthTest: false,
      uniforms: { haloAll: shine.halo, haloReach: shine.reach, haloDeep: { value: null }, haloUnproject: { value: new THREE.Matrix4() }, haloView: { value: new THREE.Vector4(0, 0, 1, 1) } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'halos';
    this.mesh.userData.shine = true;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = -1;
    this.mesh.visible = false;
    this.shapes.overrideMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.shapes.matrixWorldAutoUpdate = false;
    this.mesh.onBeforeRender = (renderer, _scene, camera) => this.look(renderer, camera);
  }

  /** Takes the depth of the faces the halos may meet, for the view that is being drawn at this moment. */
  private look(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    const root = this.mesh.parent;
    if (!root) return;
    const u = this.mesh.material.uniforms;
    const target = renderer.getRenderTarget();
    renderer.getCurrentViewport(this.size);
    const { x, y, z: w, w: h } = this.size;
    const W = Math.max(1, Math.ceil(w / 2));
    const H = Math.max(1, Math.ceil(h / 2));
    if (!this.deep) this.deep = new THREE.WebGLRenderTarget(W, H, { depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    else if (this.deep.width !== W || this.deep.height !== H) this.deep.setSize(W, H);
    const faces = root.children.filter((o) => o.visible && (o as THREE.InstancedMesh).isInstancedMesh);
    this.shapes.children = [...faces, ...this.meets.filter((o) => o.visible)];
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.deep);
    renderer.state.buffers.depth.setMask(true);
    renderer.clear();
    renderer.render(this.shapes, camera);
    renderer.setRenderTarget(target);
    renderer.shadowMap.autoUpdate = shadows;
    this.shapes.children = [];
    u['haloDeep']!.value = this.deep.depthTexture;
    (u['haloUnproject']!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (u['haloView']!.value as THREE.Vector4).set(x, y, w, h);
    this.mesh.material.uniformsNeedUpdate = true;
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
      for (const name of [AT, TINT]) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(this.room * 4), 4).setUsage(THREE.DynamicDrawUsage));
      Reflect.deleteProperty(geometry, '_maxInstanceCount');
    }
    const spots = geometry.getAttribute(AT);
    const inks = geometry.getAttribute(TINT);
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
    (this.shapes.overrideMaterial as THREE.Material).dispose();
    this.deep?.depthTexture?.dispose();
    this.deep?.dispose();
  }
}
