import * as THREE from 'three';
import { ENV_PER_SKY, NEUTRAL_GLSL, SUN_PER_KEY, studioEnvironment } from './env-light';
import { FINISH } from './finish';
import { glowReal } from './glow';
import type { Rig } from './lights';
import type { Surround } from './environment';
import { FACE_TINT, fadeGlsl, kindOf, type FaceKind, type Materials } from './materials';
import type { StageFloor } from './stage-floor';
import { surfaceGlsl } from './surface';

export type RealQuality = 'low' | 'medium' | 'high';

interface Level { taps: number; shadow: number; soft: number; aoScale: number; samples: number }

const LEVELS: Record<RealQuality, Level> = {
  low: { taps: 6, shadow: 1024, soft: 2, aoScale: 0.5, samples: 0 },
  medium: { taps: 10, shadow: 2048, soft: 3, aoScale: 0.5, samples: 4 },
  high: { taps: 16, shadow: 4096, soft: 4, aoScale: 1, samples: 4 },
};

export const FINISH_GLSL = `
float fbF = floor(vFbFinish + 0.5);
if (fbF == 1.0) { roughnessFactor = 0.07; metalnessFactor = 1.0; }
else if (fbF == 2.0) { roughnessFactor = 0.3; metalnessFactor = 0.9; }
else if (fbF == 3.0) { roughnessFactor = 0.5; metalnessFactor = 0.85; }
else if (fbF == 4.0) { roughnessFactor = 0.3; metalnessFactor = 0.45; }
else if (fbF == 5.0) { roughnessFactor = 0.85; metalnessFactor = 0.0; }
`;

function twin(from: THREE.MeshPhongMaterial, { clear, fading, surface }: FaceKind): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    vertexColors: true, side: from.side, roughness: clear ? 0.06 : 0.28, metalness: 0, ior: 1.5, specularIntensity: 1,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 ${FACE_TINT};\nattribute float ${FINISH};\nvarying vec4 vFbTint;\nvarying float vFbFinish;`)
      .replace('#include <color_vertex>', `#include <color_vertex>\nvFbTint = ${FACE_TINT};\nvFbFinish = ${FINISH};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFbTint;\nvarying float vFbFinish;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vFbTint.rgb, vFbTint.a);')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${FINISH_GLSL}`);
    if (fading) fadeGlsl(shader);
    glowReal(shader);
    if (surface) surfaceGlsl(shader, surface, true);
  };
  m.colorWrite = from.colorWrite;
  m.customProgramCacheKey = () => `fb-real${fading ? '-fade' : ''}${surface ? '-made' : ''}`;
  return m;
}

const quadVertex = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const VIEW_GLSL = `
uniform sampler2D tDepth;
uniform mat4 invProj;
vec3 viewAt(vec2 uv) {
  float d = texture2D(tDepth, uv).r;
  vec4 v = invProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
`;

const aoFragment = `
varying vec2 vUv;
${VIEW_GLSL}
uniform mat4 proj;
uniform vec2 texel;
uniform float radius;
uniform float reach;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float d = texture2D(tDepth, vUv).r;
  if (d >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 p = viewAt(vUv);
  if (-p.z > reach) { gl_FragColor = vec4(1.0); return; }
  vec3 l = viewAt(vUv - vec2(texel.x, 0.0)) - p;
  vec3 r = viewAt(vUv + vec2(texel.x, 0.0)) - p;
  vec3 b = viewAt(vUv - vec2(0.0, texel.y)) - p;
  vec3 t = viewAt(vUv + vec2(0.0, texel.y)) - p;
  vec3 dx = abs(l.z) < abs(r.z) ? -l : r;
  vec3 dy = abs(b.z) < abs(t.z) ? -b : t;
  vec3 n = normalize(cross(dx, dy));
  if (dot(n, p) > 0.0) n = -n;
  float spin = hash(gl_FragCoord.xy) * 6.2831853;
  vec3 seed = normalize(vec3(cos(spin), sin(spin), 0.3));
  vec3 tx = normalize(seed - n * dot(seed, n));
  vec3 ty = cross(n, tx);
  float hidden = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float f = (float(i) + 0.5) / float(TAPS);
    float a = float(i) * 2.39996;
    float rr = sqrt(f) * 0.8;
    vec3 h = vec3(cos(a) * rr, sin(a) * rr, sqrt(max(0.0, 1.0 - rr * rr)));
    vec3 s = p + (tx * h.x + ty * h.y + n * h.z) * radius * mix(0.15, 1.0, f * f);
    vec4 c = proj * vec4(s, 1.0);
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
    float z = viewAt(uv).z;
    float near = smoothstep(0.0, 1.0, radius / max(abs(p.z - z), 1e-4));
    hidden += (z >= s.z + radius * 0.03 + abs(p.z) * 0.008 ? 1.0 : 0.0) * near;
  }
  gl_FragColor = vec4(vec3(1.0 - hidden / float(TAPS)), 1.0);
}
`;

const compositeFragment = `
varying vec2 vUv;
${VIEW_GLSL}
uniform sampler2D tColor;
uniform sampler2D tAo;
uniform vec2 aoTexel;
uniform float strength;
${NEUTRAL_GLSL}
void main() {
  vec4 c = texture2D(tColor, vUv);
  float z = viewAt(vUv).z;
  float sum = 0.0;
  float weight = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 uv = vUv + vec2(float(x), float(y)) * aoTexel * 1.5;
      float w = 1.0 / (1.0 + abs(viewAt(uv).z - z) * 0.5);
      sum += texture2D(tAo, uv).r * w;
      weight += w;
    }
  }
  float ao = mix(1.0, sum / weight, strength);
  gl_FragColor = vec4(fbToSrgb(fbNeutral(c.rgb * ao)), 1.0 - (1.0 - c.a) * ao);
}
`;

function quad(fragment: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, number> = {}): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({ vertexShader: quadVertex, fragmentShader: fragment, uniforms, defines, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  return mesh;
}

export interface RealHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  materials: Materials;
  lights: Rig;
  scenes?: { readonly active: boolean; readonly surround: Surround; readonly stage: StageFloor; mirror(camera: THREE.Camera, rect: { x: number; y: number; w: number; h: number }): () => void };
}

export class Realism {
  on = false;
  private quality: RealQuality = 'medium';
  private readonly twins = new Map<THREE.Material, THREE.MeshPhysicalMaterial>();
  private main: THREE.WebGLRenderTarget | null = null;
  private ao: THREE.WebGLRenderTarget | null = null;
  private readonly flat = new THREE.Scene();
  private readonly back = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private aoQuad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
  private readonly composite: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly catcher: THREE.Mesh<THREE.PlaneGeometry, THREE.ShadowMaterial>;
  private readonly box = new THREE.Box3(new THREE.Vector3(-320, 0, -320), new THREE.Vector3(320, 8, 320));
  private readonly swapped: Array<[THREE.Mesh, THREE.Material | THREE.Material[], boolean, boolean]> = [];
  private readonly sphere = new THREE.Sphere();
  private readonly dir = new THREE.Vector3();

  constructor(private readonly host: RealHost) {
    this.composite = quad(compositeFragment, {
      tColor: { value: null }, tDepth: { value: null }, tAo: { value: null }, invProj: { value: new THREE.Matrix4() }, aoTexel: { value: new THREE.Vector2() }, strength: { value: 0.85 },
    });
    Object.assign(this.composite.material, {
      transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.catcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.42, depthWrite: true }));
    this.catcher.rotation.x = -Math.PI / 2;
    this.catcher.receiveShadow = true;
    this.catcher.name = 'realistic-floor';
  }

  /** The realistic match of a face material, made when it is first drawn and gone when the material is. */
  private twinOf(m: THREE.Material): THREE.MeshPhysicalMaterial | null {
    const had = this.twins.get(m);
    if (had) return had;
    const kind = kindOf(m);
    if (!kind || !(m instanceof THREE.MeshPhongMaterial)) return null;
    const made = twin(m, kind);
    this.twins.set(m, made);
    m.addEventListener('dispose', () => {
      made.dispose();
      this.twins.delete(m);
    });
    return made;
  }

  set(on: boolean, quality: RealQuality): void {
    if (quality !== this.quality && this.aoQuad) {
      this.aoQuad.material.dispose();
      this.aoQuad.geometry.dispose();
      this.aoQuad = null;
    }
    this.quality = LEVELS[quality] ? quality : 'medium';
    this.on = on;
    if (!on) this.release();
  }

  setBounds(box: THREE.Box3): void {
    if (!box.isEmpty()) this.box.copy(box);
  }

  render(camera: THREE.PerspectiveCamera, x: number, y: number, w: number, h: number): void {
    const { renderer, scene } = this.host;
    const level = LEVELS[this.quality];
    const ratio = renderer.getPixelRatio();
    const W = Math.max(1, Math.round(w * ratio));
    const H = Math.max(1, Math.round(h * ratio));
    const main = this.target(W, H, level);
    const ao = this.aoTarget(Math.max(1, Math.round(W * level.aoScale)), Math.max(1, Math.round(H * level.aoScale)));
    const aoQuad = this.aoPass(level);

    const restoreLights = this.light(level);
    const shadows = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const environment = scene.environment;
    const envIntensity = scene.environmentIntensity;
    const scenes = this.host.scenes;
    const around = this.host.lights.surrounded ? scenes?.surround : undefined;
    scene.environment = around?.reflections(renderer) ?? studioEnvironment(renderer);
    scene.environmentIntensity = around ? around.bright : restoreLights.ambient;
    scene.environmentRotation.set(0, around ? around.turn : 0, 0);
    this.swap(scene);
    const stage = scenes?.stage.mesh.visible ? scenes.stage : null;
    const plainStage = stage?.enrich();
    const sky = scenes?.surround.mesh.visible ? scenes.surround.mesh : null;
    if (sky) sky.visible = false;
    if (!scenes?.active && !stage) scene.add(this.catcher);
    const background = scene.background;
    const clearColour = renderer.getClearColor(new THREE.Color());
    const clearAlpha = renderer.getClearAlpha();
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    let unmirror: (() => void) | undefined;
    try {
      unmirror = scenes?.mirror(camera, { x: 0, y: 0, w: W, h: H });
      renderer.setRenderTarget(main);
      renderer.render(scene, camera);
    } finally {
      unmirror?.();
      scene.background = background;
      renderer.setClearColor(clearColour, clearAlpha);
      scene.remove(this.catcher);
      this.unswap();
      plainStage?.();
      if (sky) sky.visible = true;
      scene.environment = environment;
      scene.environmentIntensity = envIntensity;
      renderer.shadowMap.enabled = shadows;
      restoreLights.undo();
    }

    const depth = main.depthTexture;
    const u = aoQuad.material.uniforms as Record<string, THREE.IUniform>;
    u['tDepth']!.value = depth;
    (u['invProj']!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (u['proj']!.value as THREE.Matrix4).copy(camera.projectionMatrix);
    (u['texel']!.value as THREE.Vector2).set(1 / W, 1 / H);
    this.box.getBoundingSphere(this.sphere);
    u['radius']!.value = THREE.MathUtils.clamp(this.sphere.radius * 0.05, 4, 24);
    u['reach']!.value = camera.position.distanceTo(this.sphere.center) + this.sphere.radius * 1.5;
    this.flat.add(aoQuad);
    renderer.setRenderTarget(ao);
    renderer.render(this.flat, this.camera);
    this.flat.remove(aoQuad);

    const c = this.composite.material.uniforms as Record<string, THREE.IUniform>;
    c['tColor']!.value = main.texture;
    c['tDepth']!.value = depth;
    c['tAo']!.value = ao.texture;
    (c['invProj']!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (c['aoTexel']!.value as THREE.Vector2).set(1 / ao.width, 1 / ao.height);
    renderer.setRenderTarget(null);
    renderer.setViewport(x, y, w, h);
    this.back.background = scene.background;
    if (sky) this.back.add(sky);
    renderer.render(this.back, camera);
    if (sky) scene.add(sky);
    this.back.background = null;
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    this.flat.add(this.composite);
    renderer.render(this.flat, this.camera);
    this.flat.remove(this.composite);
    renderer.autoClear = autoClear;
  }

  dispose(): void {
    this.release();
    for (const m of this.twins.values()) m.dispose();
    this.composite.material.dispose();
    this.composite.geometry.dispose();
    this.aoQuad?.material.dispose();
    this.aoQuad?.geometry.dispose();
    this.catcher.geometry.dispose();
    this.catcher.material.dispose();
  }

  private release(): void {
    this.main?.depthTexture?.dispose();
    this.main?.dispose();
    this.ao?.dispose();
    this.main = null;
    this.ao = null;
    const key = this.host.lights.key;
    key.shadow.map?.dispose();
    key.shadow.map = null;
  }

  private target(W: number, H: number, level: Level): THREE.WebGLRenderTarget {
    if (this.main && this.main.samples !== level.samples) {
      this.main.depthTexture?.dispose();
      this.main.dispose();
      this.main = null;
    }
    if (!this.main) {
      this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: level.samples, depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    } else if (this.main.width !== W || this.main.height !== H) this.main.setSize(W, H);
    return this.main;
  }

  private aoTarget(W: number, H: number): THREE.WebGLRenderTarget {
    if (!this.ao) this.ao = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, depthBuffer: false });
    else if (this.ao.width !== W || this.ao.height !== H) this.ao.setSize(W, H);
    return this.ao;
  }

  private aoPass(level: Level): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
    this.aoQuad ??= quad(aoFragment, {
      tDepth: { value: null }, invProj: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, texel: { value: new THREE.Vector2() }, radius: { value: 8 }, reach: { value: 1e6 },
    }, { TAPS: level.taps });
    return this.aoQuad;
  }

  private light(level: Level): { ambient: number; undo(): void } {
    const { lights } = this.host;
    const key = lights.key;
    let sky: THREE.HemisphereLight | null = null;
    const others: Array<[THREE.Light, number]> = [];
    for (const child of lights.group.children) {
      if (child instanceof THREE.HemisphereLight) sky = child;
      if (child instanceof THREE.Light && child !== key) others.push([child, child.intensity]);
    }
    const keyIntensity = key.intensity;
    const ambient = (sky?.intensity ?? 1.7) * ENV_PER_SKY;
    for (const [light] of others) light.intensity = 0;
    key.intensity = keyIntensity * (lights.surrounded ? 1 : SUN_PER_KEY);
    this.box.getBoundingSphere(this.sphere);
    const r = Math.max(this.sphere.radius, 20);
    this.dir.copy(key.position).sub(key.target.position).normalize();
    const keyAt = key.position.clone();
    key.position.copy(this.sphere.center).addScaledVector(this.dir, r * 3);
    key.target.position.copy(this.sphere.center);
    key.target.updateMatrixWorld();
    key.updateMatrixWorld();
    const cam = key.shadow.camera;
    cam.left = -r * 1.1;
    cam.right = r * 1.1;
    cam.top = r * 1.1;
    cam.bottom = -r * 1.1;
    cam.near = r * 0.5;
    cam.far = r * 6;
    cam.updateProjectionMatrix();
    if (key.shadow.mapSize.x !== level.shadow) {
      key.shadow.mapSize.set(level.shadow, level.shadow);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    }
    key.shadow.radius = level.soft;
    key.shadow.blurSamples = 12;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = r * 0.002;
    key.castShadow = true;
    this.catcher.scale.set(r * 12, r * 12, 1);
    this.catcher.position.set(this.sphere.center.x, this.box.min.y + 0.05, this.sphere.center.z);
    this.catcher.updateMatrixWorld();
    return {
      ambient,
      undo: () => {
        for (const [light, was] of others) light.intensity = was;
        key.intensity = keyIntensity;
        key.castShadow = false;
        key.position.copy(keyAt);
        key.updateMatrixWorld();
      },
    };
  }

  private swap(scene: THREE.Scene): void {
    scene.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const was = mesh.material;
      const list = Array.isArray(was) ? was : [was];
      if (!list.some((m) => kindOf(m))) return;
      const next = list.map((m) => {
        const t = this.twinOf(m);
        if (!t) return m;
        if (t.transparent !== m.transparent) t.needsUpdate = true;
        t.transparent = m.transparent;
        t.opacity = m.opacity;
        t.depthWrite = m.depthWrite;
        t.visible = m.visible;
        return t;
      });
      this.swapped.push([mesh, was, mesh.castShadow, mesh.receiveShadow]);
      mesh.material = Array.isArray(was) ? next : (next[0] as THREE.Material);
      mesh.castShadow = !mesh.userData.noShadow;
      mesh.receiveShadow = true;
    });
  }

  private unswap(): void {
    for (const [mesh, was, cast, receive] of this.swapped) {
      mesh.material = was;
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
    }
    this.swapped.length = 0;
  }
}
