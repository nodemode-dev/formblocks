import * as THREE from 'three';
import { TEX_W, buildTrace, type TraceData, type TraceInput } from './bvh';
import { CameraRig } from './camera';
import type { ColourTable } from './colours';
import { ENV_GLSL, ENV_PER_SKY, NEUTRAL_GLSL, SUN_PER_KEY, sunFrom } from './env-light';
import type { Rig } from './lights';
import type { ModelScene } from './model-scene';
import { aimOf } from './named-views';
import type { PartShape } from './part-shape';
import type { ViewName } from './doc-types';
import { smoothNormals } from './smooth-normals';
import { shine } from './glow';
import type { SceneLights } from './scene-lights';
import { SURFACE_GLSL, TraceSurfaces, traceStage } from './trace-surfaces';
import { LIGHT_GLSL, traceLook, type LensPose } from './trace-lights';
import type { SceneInk } from './tokens';

export const SAMPLES_MAX = 4096;
const TRIANGLES_MAX = 6_000_000;
const BOUNCES = 4;
const GLOW_LIGHT = 3;

export interface TraceSpec {
  width: number;
  height: number;
  samples: number;
  background: 'scene' | 'white' | 'transparent';
  ground: boolean;
  view?: ViewName | 'current';
  pose?: LensPose | null;
}

export interface TraceHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  rig: CameraRig;
  model: ModelScene;
  lights: Rig;
  scenes?: SceneLights;
  table: ColourTable;
  ink(): SceneInk;
  smooth(): boolean;
}

export interface TraceProgress { done: number; of: number }

export class TraceCancelled extends Error {
  constructor() {
    super('The render was cancelled.');
    this.name = 'TraceCancelled';
  }
}

const smoothed = new WeakMap<PartShape, Float32Array>();

function normalsOf(shape: PartShape, smooth: boolean): Float32Array {
  if (!smooth) return shape.mesh.normals;
  let n = smoothed.get(shape);
  if (!n) {
    n = smoothNormals(shape.mesh.positions, shape.mesh.normals, shape.mesh.edges);
    smoothed.set(shape, n);
  }
  return n;
}

const MAT_TEXELS = 3;

interface Gathered { input: TraceInput; mats: Float32Array; box: THREE.Box3; glows: boolean; surfaces: TraceSurfaces }

function gather(host: TraceHost): Gathered {
  const { model, table } = host;
  const smooth = host.smooth();
  let total = 0;
  for (const batch of model.drawn()) if (batch.shape) total += batch.shape.triangles * batch.count;
  if (total > TRIANGLES_MAX) throw new Error(`The model has ${total} triangles in view; a render takes at most ${TRIANGLES_MAX}.`);
  const positions = new Float32Array(total * 9);
  const normals = new Float32Array(total * 9);
  const materials = new Uint32Array(total);
  const places = new Uint32Array(total);
  const surfaces = new TraceSurfaces();
  const strength = shine.glow.value;
  const ink = new THREE.Color();
  const ids = new Map<string, number>();
  const mats: number[] = [];
  let glows = false;
  const box = new THREE.Box3();
  const m = new THREE.Matrix4();
  const nm = new THREE.Matrix3();
  const v = new THREE.Vector3();
  const root = model.root.matrixWorld;
  let at = 0;
  for (const batch of model.drawn()) {
    const shape = batch.shape;
    if (!shape || !batch.count) continue;
    const { positions: pos, colours, triangles } = shape.mesh;
    const nrm = normalsOf(shape, smooth);
    const local = new Uint32Array(triangles);
    const { surface, ink: inked } = batch.finish;
    const live = surface?.material.live ? surface : null;
    if (inked) ink.set(inked);
    if (live?.material.shines) glows = true;
    for (let t = 0; t < triangles; t++) {
      const code = colours[t] ?? 16;
      const worn = live && code === 16 ? surfaces.idOf(live) : 0;
      const c = table.faceOf(code, batch.colour);
      const f = table.finishOf(code, batch.colour);
      const alpha = surface && code === 16 ? 1 : c.a;
      const glow = Math.max(batch.glow, table.glowOf(code, batch.colour)) * strength;
      if (glow) glows = true;
      const hue = inked ? ink : worn && live ? live.material.hue : c;
      const key = `${c.r},${c.g},${c.b},${alpha},${f},${glow},${inked},${worn}`;
      let id = ids.get(key);
      if (id === undefined) {
        id = ids.size;
        ids.set(key, id);
        const k = glow / Math.max(hue.r, hue.g, hue.b, 0.35);
        mats.push(c.r, c.g, c.b, alpha, f, worn, 0, 0, hue.r * k, hue.g * k, hue.b * k, worn && !inked ? glow : 0);
      }
      local[t] = id;
    }
    for (let slot = 0; slot < batch.count; slot++) {
      batch.matrixAt(slot, m).premultiply(root);
      const place = live ? surfaces.stand(m, batch.seedAt(slot)) : 0;
      nm.getNormalMatrix(m);
      for (let t = 0; t < triangles; t++) {
        for (let k = 0; k < 3; k++) {
          const i = t * 9 + k * 3;
          v.set(pos[i] ?? 0, pos[i + 1] ?? 0, pos[i + 2] ?? 0).applyMatrix4(m);
          box.expandByPoint(v);
          positions[at * 9 + k * 3] = v.x;
          positions[at * 9 + k * 3 + 1] = v.y;
          positions[at * 9 + k * 3 + 2] = v.z;
          v.set(nrm[i] ?? 0, nrm[i + 1] ?? 0, nrm[i + 2] ?? 0).applyMatrix3(nm).normalize();
          normals[at * 9 + k * 3] = v.x;
          normals[at * 9 + k * 3 + 1] = v.y;
          normals[at * 9 + k * 3 + 2] = v.z;
        }
        materials[at] = local[t] as number;
        places[at] = place;
        at++;
      }
    }
  }
  const matRows = Math.max(1, Math.ceil(mats.length / 4 / TEX_W));
  const matData = new Float32Array(matRows * TEX_W * 4);
  matData.set(mats);
  return { input: { positions, normals, materials, places }, mats: matData, box, glows, surfaces };
}

function build(input: TraceInput, signal?: AbortSignal): Promise<TraceData> {
  if (typeof Worker === 'undefined') return Promise.resolve(buildTrace(input));
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./bvh-worker.ts', import.meta.url), { type: 'module' });
    } catch {
      resolve(buildTrace(input));
      return;
    }
    const stop = (): void => { worker.terminate(); reject(new TraceCancelled()); };
    signal?.addEventListener('abort', stop, { once: true });
    worker.onmessage = (e: MessageEvent<TraceData>) => {
      signal?.removeEventListener('abort', stop);
      worker.terminate();
      resolve(e.data);
    };
    worker.onerror = () => {
      signal?.removeEventListener('abort', stop);
      worker.terminate();
      try { resolve(buildTrace(input)); } catch (err) { reject(err); }
    };
    worker.postMessage(input, [input.positions.buffer, input.normals.buffer, input.materials.buffer, input.places.buffer]);
  });
}

function dataTexture(data: Float32Array, rows: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, TEX_W, rows, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

function cameraFor(host: TraceHost, spec: TraceSpec, box: THREE.Box3): THREE.PerspectiveCamera {
  const aspect = spec.width / spec.height;
  let rig = host.rig;
  if (spec.pose || (spec.view && spec.view !== 'current')) {
    rig = new CameraRig();
    rig.size(aspect * 1000, 1000);
    rig.setBounds(box);
    if (spec.pose) rig.place(spec.pose, false);
    else {
      const aim = aimOf(spec.view as ViewName);
      rig.look(aim.from, aim.up, box, false);
    }
  }
  const camera = rig.camera.clone();
  camera.fov = rig.fov;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  rig.shape(camera, rig.distance);
  camera.updateMatrixWorld(true);
  return camera;
}

const vertex = `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const traceFragment = `
precision highp float;
precision highp int;
precision highp sampler2D;
#define TW ${TEX_W}
#define PI 3.14159265
uniform sampler2D uTris;
uniform sampler2D uNodes;
uniform sampler2D uMats;
uniform sampler2D uPrev;
uniform sampler2D uBack;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec2 uSize;
uniform int uFrame;
uniform vec3 uSunDir;
uniform float uSunCos;
uniform vec3 uSun;
uniform float uEnvScale;
uniform float uFloorY;
uniform float uFloorOn;
uniform float uFloorAlbedo;
uniform float uCatch;
uniform float uEps;
uniform int uEmpty;
layout(location = 0) out highp vec4 fragOut;
${ENV_GLSL}
${NEUTRAL_GLSL}
uint rng;
uint pcg() {
  rng = rng * 747796405u + 2891336453u;
  uint w = ((rng >> ((rng >> 28u) + 4u)) ^ rng) * 277803737u;
  return (w >> 22u) ^ w;
}
float rnd() { return float(pcg()) / 4294967296.0; }
vec4 fetch(sampler2D t, int i) { return texelFetch(t, ivec2(i % TW, i / TW), 0); }
void frame(vec3 n, out vec3 t, out vec3 b) {
  t = normalize(abs(n.x) > 0.5 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
  b = cross(n, t);
}
vec3 cosDir(vec3 n) {
  float r1 = rnd(), r2 = rnd();
  float phi = 6.2831853 * r1;
  float s = sqrt(r2);
  vec3 t, b;
  frame(n, t, b);
  return normalize(t * cos(phi) * s + b * sin(phi) * s + n * sqrt(max(0.0, 1.0 - r2)));
}
vec3 ggxHalf(vec3 n, float a) {
  float r1 = rnd(), r2 = rnd();
  float phi = 6.2831853 * r1;
  float ct = sqrt((1.0 - r2) / (1.0 + (a * a - 1.0) * r2));
  float st = sqrt(max(0.0, 1.0 - ct * ct));
  vec3 t, b;
  frame(n, t, b);
  return normalize(t * cos(phi) * st + b * sin(phi) * st + n * ct);
}
vec3 sunDir() {
  float z = mix(uSunCos, 1.0, rnd());
  float r = sqrt(max(0.0, 1.0 - z * z));
  float phi = 6.2831853 * rnd();
  vec3 t, b;
  frame(uSunDir, t, b);
  return normalize(t * cos(phi) * r + b * sin(phi) * r + uSunDir * z);
}
float ggxD(float nh, float a) {
  float a2 = a * a;
  float d = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d);
}
float g1(float nx, float a) {
  float k = a * 0.5;
  return nx / (nx * (1.0 - k) + k);
}
vec3 schlick(vec3 f0, float c) { return f0 + (1.0 - f0) * pow(1.0 - clamp(c, 0.0, 1.0), 5.0); }
bool box(vec3 o, vec3 inv, vec3 lo, vec3 hi, float tmax, out float tn) {
  vec3 a = (lo - o) * inv;
  vec3 b = (hi - o) * inv;
  vec3 s = min(a, b);
  vec3 l = max(a, b);
  tn = max(max(s.x, s.y), max(s.z, 0.0));
  float tf = min(min(l.x, l.y), min(l.z, tmax));
  return tn <= tf;
}
float hitT;
int hitTri;
vec2 hitUv;
bool trace(vec3 o, vec3 d, float tmax, bool any) {
  hitT = tmax;
  hitTri = -1;
  if (uEmpty == 1) return false;
  vec3 inv = 1.0 / (d + vec3(equal(d, vec3(0.0))) * 1e-9);
  int stack[48];
  int sp = 0;
  int node = 0;
  float tn;
  if (!box(o, inv, fetch(uNodes, 0).xyz, fetch(uNodes, 1).xyz, tmax, tn)) return false;
  for (int iter = 0; iter < 8192; iter++) {
    vec4 a = fetch(uNodes, node * 2);
    vec4 b = fetch(uNodes, node * 2 + 1);
    int count = int(a.w);
    int idx = int(b.w);
    if (count > 0) {
      for (int k = 0; k < count; k++) {
        int tri = idx + k;
        vec3 v0 = fetch(uTris, tri * 6).xyz;
        vec3 e1 = fetch(uTris, tri * 6 + 1).xyz - v0;
        vec3 e2 = fetch(uTris, tri * 6 + 2).xyz - v0;
        vec3 p = cross(d, e2);
        float det = dot(e1, p);
        if (abs(det) < 1e-14) continue;
        float id = 1.0 / det;
        vec3 s = o - v0;
        float u = dot(s, p) * id;
        if (u < 0.0 || u > 1.0) continue;
        vec3 q = cross(s, e1);
        float v = dot(d, q) * id;
        if (v < 0.0 || u + v > 1.0) continue;
        float t = dot(e2, q) * id;
        if (t > uEps * 0.1 && t < hitT) {
          hitT = t;
          hitTri = tri;
          hitUv = vec2(u, v);
          if (any) return true;
        }
      }
      if (sp == 0) break;
      node = stack[--sp];
      continue;
    }
    vec4 la = fetch(uNodes, idx * 2);
    vec4 lb = fetch(uNodes, idx * 2 + 1);
    vec4 ra = fetch(uNodes, idx * 2 + 2);
    vec4 rb = fetch(uNodes, idx * 2 + 3);
    float tl, tr;
    bool hl = box(o, inv, la.xyz, lb.xyz, hitT, tl);
    bool hr = box(o, inv, ra.xyz, rb.xyz, hitT, tr);
    if (hl && hr) {
      node = tl <= tr ? idx : idx + 1;
      if (sp < 48) stack[sp++] = tl <= tr ? idx + 1 : idx;
    } else if (hl) node = idx;
    else if (hr) node = idx + 1;
    else {
      if (sp == 0) break;
      node = stack[--sp];
    }
  }
  return hitTri >= 0;
}
vec4 matOf(int tri, out float finish, out int surf) {
  int id = int(fetch(uTris, tri * 6).w) * ${MAT_TEXELS};
  vec4 more = fetch(uMats, id + 1);
  finish = more.x;
  surf = int(more.y);
  return fetch(uMats, id);
}
vec4 matOf(int tri, out float finish) {
  int surf;
  return matOf(tri, finish, surf);
}
vec3 glowOf(int tri) {
  int id = int(fetch(uTris, tri * 6).w) * ${MAT_TEXELS};
  return fetch(uMats, id + 2).rgb * ${GLOW_LIGHT.toFixed(1)};
}
vec3 tintOf(vec4 m) { return mix(vec3(1.0), m.rgb, clamp(m.a * 1.6, 0.0, 0.95)); }
vec3 shadow(vec3 o, vec3 L, float far) {
  if (!trace(o, L, far, true)) return vec3(1.0);
  float f;
  if (matOf(hitTri, f).a >= 1.0) return vec3(0.0);
  vec3 T = vec3(1.0);
  for (int i = 0; i < 8; i++) {
    if (!trace(o, L, far, false)) return T;
    vec4 m = matOf(hitTri, f);
    if (m.a >= 1.0) return vec3(0.0);
    T *= tintOf(m) * 0.92;
    o += L * (hitT + uEps);
    if (far < 1e29) far -= hitT + uEps;
  }
  return T;
}
vec3 shadow(vec3 o, vec3 L) { return shadow(o, L, 1e30); }
float floorAt(vec3 o, vec3 d) {
  if (uFloorOn < 0.5 || d.y >= -1e-6 || o.y <= uFloorY) return 1e30;
  return (uFloorY - o.y) / d.y;
}
uniform float uLens;
uniform float uFocus;
${SURFACE_GLSL}
${LIGHT_GLSL}
uniform float uGlows;
vec4 floorShine(vec3 p, vec4 seen) {
  if (uGlows < 0.5) return seen;
  vec3 n = vec3(0.0, 1.0, 0.0);
  if (!trace(p + n * uEps, cosDir(n), 1e30, false)) return seen;
  vec3 shine = min(glowOf(hitTri) * uFloorAlbedo, vec3(1.0));
  return vec4(seen.rgb + shine, seen.a + (1.0 - seen.a) * max(shine.r, max(shine.g, shine.b)));
}
void main() {
  vec2 px = gl_FragCoord.xy;
  rng = uint(px.x) * 1973u + uint(px.y) * 9277u + uint(uFrame) * 26699u + 1u;
  pcg();
  vec2 uv = (px - 0.5 + vec2(rnd(), rnd())) / uSize;
  vec2 ndc = uv * 2.0 - 1.0;
  vec4 p0 = uInvProj * vec4(ndc, -1.0, 1.0);
  vec4 p1 = uInvProj * vec4(ndc, 1.0, 1.0);
  vec3 o = (uCamWorld * vec4(p0.xyz / p0.w, 1.0)).xyz;
  vec3 d = normalize((uCamWorld * vec4(p1.xyz / p1.w, 1.0)).xyz - o);
  if (uLens > 0.0) {
    vec3 eye = uCamWorld[3].xyz;
    vec3 sharp = eye + d * (uFocus / max(dot(d, -normalize(uCamWorld[2].xyz)), 1e-4));
    float r = uLens * sqrt(rnd());
    float phi = 6.2831853 * rnd();
    o = eye + normalize(uCamWorld[0].xyz) * cos(phi) * r + normalize(uCamWorld[1].xyz) * sin(phi) * r;
    d = normalize(sharp - o);
  }
  vec4 back = texture(uBack, px / uSize);
  vec4 prev = texelFetch(uPrev, ivec2(px), 0);
  vec3 through = vec3(1.0);
  vec3 radiance = vec3(0.0);
  vec4 sampleOut = vec4(0.0);
  vec3 haze = vec3(0.0);
  bool done = false;
  int diffuse = 0;
  float odds = 0.0;
  for (int i = 0; i < 24; i++) {
    bool hit = trace(o, d, 1e30, false);
    float tf = floorAt(o, d);
    if (i == 0 && uBeamCount > 0) {
      float keptT = hitT;
      int keptTri = hitTri;
      vec2 keptUv = hitUv;
      haze = hazeOn(o, d, min(hit ? hitT : 1e30, tf));
      hitT = keptT;
      hitTri = keptTri;
      hitUv = keptUv;
    }
    bool stage = uStage > 0.5 && tf < hitT;
    bool gone = stage && rnd() < stageFade(o + d * tf);
    if (tf < hitT && !stage) {
      vec3 p = o + d * tf;
      vec3 n = vec3(0.0, 1.0, 0.0);
      if (i == 0 && uLightCount > 0) {
        sampleOut = floorShine(p, floorSeen(p, back));
        done = true;
        break;
      }
      if (i == 0) {
        float sunW = dot(uSun, vec3(0.333));
        float skyW = uEnvScale * 2.4;
        vec3 L = rnd() < sunW / max(sunW + skyW, 1e-4) ? sunDir() : skyward(n);
        float k = uCatch * (1.0 - dot(shadow(p + n * uEps, L), vec3(0.333)));
        sampleOut = floorShine(p, vec4(back.rgb * (1.0 - k), back.a + (1.0 - back.a) * k));
        done = true;
        break;
      }
      vec3 L = sunDir();
      if (L.y > 0.0) radiance += through * shadow(p + n * uEps, L) * uSun * uFloorAlbedo / PI * L.y;
      if (uLightCount > 0) radiance += through * lightsAt(p, n, n, -d, 1.0, vec3(uFloorAlbedo), vec3(0.0), 0.0);
      through *= uFloorAlbedo;
      d = cosDir(n);
      o = p + n * uEps;
      odds = 0.0;
      diffuse++;
    } else if ((!hit && !stage) || gone) {
      if (i == 0) { sampleOut = uAroundShown > 0.5 ? vec4(fbNeutral(aroundSeen(uFlatView.x > 0.0 ? normalize(mat3(uCamWorld) * vec3(ndc * uFlatView, -1.0)) : d)), 1.0) : back; done = true; break; }
      radiance += through * aroundFrom(d) * (uAround > 0.5 && odds > 0.0 ? odds / (odds + oddsOf(d)) : 1.0);
      break;
    } else {
      vec3 p = o + d * (stage ? tf : hitT);
      vec3 v = -d;
      vec3 ng = vec3(0.0, 1.0, 0.0);
      vec3 n = ng;
      vec4 m = vec4(1.0);
      float f = 0.0;
      float rough = 0.25;
      float metal = 0.0;
      if (stage) {
        Skin k = stageSkin(p);
        m.rgb = k.base;
        rough = k.rough;
        metal = k.metal;
        n = dot(k.n, v) > 0.02 ? k.n : n;
        radiance += through * k.base * k.shine * ${GLOW_LIGHT.toFixed(1)};
      } else {
        int tri = hitTri;
        vec2 bc = hitUv;
        vec4 first = fetch(uTris, tri * 6);
        vec4 second = fetch(uTris, tri * 6 + 1);
        ng = normalize(cross(second.xyz - first.xyz, fetch(uTris, tri * 6 + 2).xyz - first.xyz));
        n = normalize(fetch(uTris, tri * 6 + 3).xyz * (1.0 - bc.x - bc.y) + fetch(uTris, tri * 6 + 4).xyz * bc.x + fetch(uTris, tri * 6 + 5).xyz * bc.y);
        float side = dot(n, ng) < 0.0 ? -1.0 : 1.0;
        float finish;
        int surf;
        m = matOf(tri, finish, surf);
        f = floor(finish + 0.5);
        if (f == 1.0) { rough = 0.06; metal = 1.0; }
        else if (f == 2.0) { rough = 0.3; metal = 0.9; }
        else if (f == 3.0) { rough = 0.5; metal = 0.85; }
        else if (f == 4.0) { rough = 0.3; metal = 0.45; }
        else if (f == 5.0) { rough = 0.8; }
        float textured = surf > 0 ? fetch(uMats, int(first.w) * ${MAT_TEXELS} + 2).w : 0.0;
        if (uGlows > 0.5 && textured <= 0.0) radiance += through * glowOf(tri);
        if (surf > 0) {
          Skin k = wear(surf, int(second.w), p, n, m.rgb);
          k.shine = max(k.shine, textured / max(max(k.base.r, max(k.base.g, k.base.b)), 0.35));
          m.rgb = k.base;
          rough = k.rough;
          metal = k.metal;
          f = 0.0;
          radiance += through * k.base * k.shine * ${GLOW_LIGHT.toFixed(1)};
          if (dot(k.n, v) * dot(n, v) > 0.0) n = k.n;
        }
        n *= side;
        if (dot(ng, d) > 0.0) { ng = -ng; n = -n; }
      }
      float nv = max(dot(n, v), 1e-4);
      if (m.a < 1.0) {
        float R = schlick(vec3(0.04), nv).r;
        R = 2.0 * R / (1.0 + R);
        if (rnd() < R) {
          d = reflect(d, n);
          o = p + ng * uEps;
          odds = 0.0;
        } else {
          through *= tintOf(m);
          o = p + d * uEps;
        }
        continue;
      }
      float a = max(rough * rough, 0.002);
      vec3 f0 = mix(vec3(stage ? fbPolish(rough) : f == 5.0 ? 0.03 : 0.04), m.rgb, metal);
      vec3 albedo = m.rgb * (1.0 - metal);
      vec3 L = sunDir();
      float nl = dot(n, L);
      if (nl > 0.0 && dot(ng, L) > 0.0 && dot(uSun, vec3(1.0)) > 0.0) {
        vec3 T = shadow(p + ng * uEps, L);
        if (dot(T, vec3(1.0)) > 0.0) {
          vec3 h = normalize(v + L);
          float nh = max(dot(n, h), 0.0);
          float vh = max(dot(v, h), 0.0);
          vec3 F = schlick(f0, vh);
          vec3 spec = F * ggxD(nh, a) * g1(nl, a) * g1(nv, a) / (4.0 * nl * nv);
          radiance += through * T * uSun * (albedo * (1.0 - F) / PI + spec) * nl;
        }
      }
      if (uLightCount > 0) radiance += through * lightsAt(p, n, ng, v, nv, albedo, f0, a);
      vec3 Fv = schlick(f0, nv);
      float ps = metal > 0.99 ? 1.0 : clamp(max(Fv.r, max(Fv.g, Fv.b)), 0.08, 0.92);
      if (uAround > 0.5) {
        float found;
        vec3 A = pickAround(found);
        float na = dot(n, A);
        if (na > 0.0 && dot(ng, A) > 0.0 && found > 0.0) {
          vec3 from = p + ng * uEps;
          float tg = floorAt(from, A);
          float open = tg >= 1e29 ? 1.0 : uStage > 0.5 ? stageFade(from + A * tg) : 0.0;
          vec3 T = open > 0.0 ? shadow(from, A) * open : vec3(0.0);
          if (dot(T, vec3(1.0)) > 0.0) {
            vec3 h = normalize(v + A);
            float nh = max(dot(n, h), 1e-4);
            float vh = max(dot(v, h), 1e-4);
            vec3 F = schlick(f0, vh);
            float D = ggxD(nh, a);
            vec3 spec = F * D * g1(na, a) * g1(nv, a) / (4.0 * na * nv);
            float same = ps * D * nh / (4.0 * vh) + (1.0 - ps) * na / PI;
            radiance += through * T * aroundExact(A) * (albedo * (1.0 - F) / PI + spec) * na / (found + same);
          }
        }
      }
      if (rnd() < ps) {
        vec3 h = ggxHalf(n, a);
        vec3 nd = reflect(d, h);
        float nl2 = dot(n, nd);
        if (nl2 <= 0.0) break;
        float vh = max(dot(v, h), 1e-4);
        float nh = max(dot(n, h), 1e-4);
        through *= schlick(f0, vh) * g1(nl2, a) * g1(nv, a) * vh / (nv * nh) / ps;
        d = nd;
      } else {
        d = cosDir(n);
        through *= albedo * (1.0 - Fv) / (1.0 - ps);
        diffuse++;
      }
      vec3 hb = normalize(v + d);
      odds = ps * ggxD(max(dot(n, hb), 1e-4), a) * max(dot(n, hb), 1e-4) / (4.0 * max(dot(v, hb), 1e-4)) + (1.0 - ps) * max(dot(n, d), 0.0) / PI;
      o = p + (dot(d, ng) >= 0.0 ? ng : -ng) * uEps;
    }
    if (diffuse > ${BOUNCES}) break;
    if (i > 2) {
      float q = clamp(max(through.r, max(through.g, through.b)), 0.05, 0.95);
      if (rnd() > q) break;
      through /= q;
    }
  }
  if (!done) sampleOut = vec4(fbNeutral(min(radiance, vec3(32.0))), 1.0);
  sampleOut = vec4(sampleOut.rgb + haze, sampleOut.a + (1.0 - sampleOut.a) * min(max(haze.r, max(haze.g, haze.b)), 1.0));
  if (any(isnan(sampleOut)) || any(isinf(sampleOut))) sampleOut = back;
  fragOut = prev + sampleOut;
}
`;

const resolveFragment = `
precision highp float;
uniform sampler2D uSum;
uniform float uCount;
layout(location = 0) out highp vec4 fragOut;
${NEUTRAL_GLSL}
void main() {
  vec4 s = texelFetch(uSum, ivec2(gl_FragCoord.xy), 0) / uCount;
  vec3 rgb = s.a > 1e-4 ? s.rgb / s.a : vec3(0.0);
  fragOut = vec4(fbToSrgb(rgb), clamp(s.a, 0.0, 1.0));
}
`;

function frameWait(signal?: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new TraceCancelled()); return; }
    requestAnimationFrame((t) => (signal?.aborted ? reject(new TraceCancelled()) : resolve(t)));
  });
}

function encode(pixels: Uint8Array, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('This window cannot make a 2D canvas to write the PNG.'));
  const out = new Uint8ClampedArray(width * height * 4);
  for (let r = 0; r < height; r++) out.set(pixels.subarray(r * width * 4, (r + 1) * width * 4), (height - 1 - r) * width * 4);
  context.putImageData(new ImageData(out, width, height), 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      canvas.width = canvas.height = 0;
      if (blob) resolve(blob);
      else reject(new Error('The window could not write the PNG; the image may be too large for this computer.'));
    }, 'image/png');
  });
}

function broken(renderer: THREE.WebGLRenderer, material: THREE.Material): void {
  const held = renderer.properties.get(material) as { currentProgram?: { diagnostics?: { runnable: boolean } } };
  if (held.currentProgram?.diagnostics?.runnable === false) throw new Error('This graphics driver could not build the path tracer; nothing was rendered.');
}

let running: Promise<unknown> = Promise.resolve();

export function pathTrace(host: TraceHost, spec: TraceSpec, progress: (p: TraceProgress) => void, signal?: AbortSignal): Promise<Blob> {
  const job = running.then(() => run(host, spec, progress, signal));
  running = job.catch(() => undefined);
  return job;
}

async function run(host: TraceHost, spec: TraceSpec, progress: (p: TraceProgress) => void, signal?: AbortSignal): Promise<Blob> {
  const { renderer } = host;
  const W = spec.width;
  const H = spec.height;
  const samples = Math.max(1, Math.min(SAMPLES_MAX, Math.round(spec.samples)));
  if (!renderer.capabilities.isWebGL2) throw new Error('Render Image needs WebGL 2.');
  if (signal?.aborted) throw new TraceCancelled();
  progress({ done: 0, of: samples });
  await Promise.all([host.model.ready(), host.scenes?.ready()]);
  const gathered = gather(host);
  const camera = cameraFor(host, spec, gathered.box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-320, 0, -320), new THREE.Vector3(320, 8, 320)) : gathered.box);
  const sun = sunFrom(camera, new THREE.Vector3());
  const empty = gathered.input.materials.length === 0;
  const data = await build(gathered.input, signal);
  const nodes = dataTexture(data.nodes, data.nodeRows);
  const tris = dataTexture(data.tris, data.triRows);
  const mats = dataTexture(gathered.mats, gathered.mats.length / 4 / TEX_W);
  const floatOpts = { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false } as const;
  const sums = [new THREE.WebGLRenderTarget(W, H, floatOpts), new THREE.WebGLRenderTarget(W, H, floatOpts)];
  const back = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
  const out = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, depthBuffer: false });
  const flat = new THREE.Scene();
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plane = new THREE.PlaneGeometry(2, 2);
  const radius = gathered.box.isEmpty() ? 300 : gathered.box.getBoundingSphere(new THREE.Sphere()).radius;
  let skyIntensity = 1.7;
  for (const child of host.lights.group.children) if (child instanceof THREE.HemisphereLight) skyIntensity = child.intensity;
  const key = host.lights.key.intensity * SUN_PER_KEY;
  const sunCone = 0.06;
  const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
  const sphere = gathered.box.isEmpty() ? new THREE.Sphere(new THREE.Vector3(), radius) : gathered.box.getBoundingSphere(new THREE.Sphere());
  const sharp = spec.pose ? eye.distanceTo(new THREE.Vector3().fromArray(spec.pose.target)) : eye.distanceTo(sphere.center);
  const look = traceLook(host.scenes, skyIntensity, sphere, spec.pose ?? null, camera, sharp);
  const stage = traceStage(host.scenes, host.lights.flat, { ground: spec.ground && spec.background === 'scene', shown: spec.background === 'scene' }, sphere, camera, gathered.surfaces);
  const worn = gathered.surfaces.textures();
  const uniforms: Record<string, THREE.IUniform> = {
    ...look.uniforms, ...stage.uniforms, ...worn.uniforms,
    uTris: { value: tris }, uNodes: { value: nodes }, uMats: { value: mats }, uPrev: { value: null }, uBack: { value: back.texture },
    uInvProj: { value: camera.projectionMatrixInverse.clone() }, uCamWorld: { value: camera.matrixWorld.clone() },
    uSize: { value: new THREE.Vector2(W, H) }, uFrame: { value: 0 },
    uSunDir: { value: stage.sun?.dir ?? sun }, uSunCos: { value: stage.sun?.cos ?? Math.cos(sunCone) },
    uSun: { value: stage.sun ? new THREE.Vector3(stage.sun.light.r, stage.sun.light.g, stage.sun.light.b) : stage.around ? new THREE.Vector3() : new THREE.Vector3(key, key * 0.97, key * 0.92) },
    uEnvScale: { value: skyIntensity * ENV_PER_SKY },
    uFloorY: { value: gathered.box.isEmpty() ? 0 : gathered.box.min.y }, uFloorOn: { value: spec.ground ? 1 : 0 }, uFloorAlbedo: { value: 0.45 }, uCatch: { value: 0.55 },
    uGlows: { value: gathered.glows ? 1 : 0 },
    uEps: { value: Math.max(0.005, radius * 2e-5) }, uEmpty: { value: empty ? 1 : 0 },
  };
  const traceMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vertex, fragmentShader: traceFragment, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const resolveMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vertex, fragmentShader: resolveFragment, uniforms: { uSum: { value: null }, uCount: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const quad = new THREE.Mesh(plane, traceMat);
  quad.frustumCulled = false;
  flat.add(quad);
  const clearColour = renderer.getClearColor(new THREE.Color());
  const clearAlpha = renderer.getClearAlpha();
  const autoClear = renderer.autoClear;
  try {
    const bgScene = new THREE.Scene();
    const ink = host.ink().background;
    if (spec.background === 'white') bgScene.background = new THREE.Color(0xffffff);
    else if (spec.background === 'scene') bgScene.background = host.scene.background ?? ink.clone();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(back);
    renderer.clear();
    renderer.render(bgScene, ortho);
    for (const s of sums) { renderer.setRenderTarget(s); renderer.clear(); }
    renderer.autoClear = false;
    let band = Math.max(8, Math.min(H, Math.round(65536 / W)));
    let last = await frameWait(signal);
    let read = 0;
    for (let pass = 0; pass < samples; pass++) {
      uniforms['uFrame']!.value = pass;
      uniforms['uPrev']!.value = sums[read]!.texture;
      const write = sums[1 - read]!;
      for (let y = 0; y < H; ) {
        const h = Math.min(band, H - y);
        write.viewport.set(0, 0, W, H);
        write.scissor.set(0, y, W, h);
        write.scissorTest = true;
        quad.material = traceMat;
        renderer.setRenderTarget(write);
        renderer.render(flat, ortho);
        renderer.setRenderTarget(null);
        if (pass === 0 && y === 0) broken(renderer, traceMat);
        y += h;
        const now = await frameWait(signal);
        const spent = now - last;
        last = now;
        if (spent > 60) band = Math.max(4, Math.floor(band * 0.6));
        else if (spent < 30) band = Math.min(H, Math.ceil(band * 1.3) + 1);
        progress({ done: pass + y / H, of: samples });
      }
      write.scissorTest = false;
      read = 1 - read;
    }
    quad.material = resolveMat;
    resolveMat.uniforms['uSum']!.value = sums[read]!.texture;
    resolveMat.uniforms['uCount']!.value = samples;
    renderer.setRenderTarget(out);
    renderer.render(flat, ortho);
    const pixels = new Uint8Array(W * H * 4);
    renderer.readRenderTargetPixels(out, 0, 0, W, H, pixels);
    renderer.setRenderTarget(null);
    progress({ done: samples, of: samples });
    return await encode(pixels, W, H);
  } finally {
    renderer.autoClear = autoClear;
    renderer.setRenderTarget(null);
    renderer.setClearColor(clearColour, clearAlpha);
    look.dispose();
    stage.dispose();
    worn.dispose();
    for (const t of [nodes, tris, mats]) t.dispose();
    for (const t of [...sums, back, out]) t.dispose();
    traceMat.dispose();
    resolveMat.dispose();
    plane.dispose();
  }
}
