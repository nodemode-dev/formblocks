import * as THREE from 'three';
import { TEX_W } from './bvh';
import { BEAM_GLSL, beamOf } from './beams';
import type { CameraPose } from './camera';
import { FLOOR_FAR, FLOOR_NEAR, FLOOR_SUN } from './scene-floor';
import { lampOf, type SceneLights } from './scene-lights';

/** What a camera adds to a pose: the width of its lens opening and the distance that is sharp, in LDraw units; 0 for all sharp and for the distance to the target. */
export interface LensPose extends CameraPose { opening?: number; focus_distance?: number }

const BEAMS_MOST = 8;

function beamUniforms(lights: SceneLights | undefined): Record<string, THREE.IUniform> {
  const found = (lights?.lit() ?? []).flatMap((l) => beamOf(l, lights?.exposure ?? 1) ?? []).slice(0, BEAMS_MOST);
  const all = <T>(make: (b: (typeof found)[number] | undefined) => T): T[] => Array.from({ length: BEAMS_MOST }, (_v, i) => make(found[i]));
  return {
    uBeamCount: { value: found.length },
    uBeamApex: { value: all((b) => b?.apex ?? new THREE.Vector3()) },
    uBeamAxis: { value: all((b) => b?.axis ?? new THREE.Vector3(0, -1, 0)) },
    uBeamColour: { value: all((b) => new THREE.Vector3(b?.colour.r ?? 0, b?.colour.g ?? 0, b?.colour.b ?? 0)) },
    uBeamCone: { value: all((b) => new THREE.Vector4(b?.edge ?? 1, b?.core ?? 1, b?.length ?? 1, (b?.strength ?? 0) * 6)) },
  };
}

export const LIGHT_GLSL = `
uniform sampler2D uLights;
uniform int uLightCount;
uniform float uSkyLight;
uniform float uPool;
uniform vec4 uFloorSpan;
vec3 lightFrom(int i, vec3 p, out vec3 L, out float far) {
  vec4 a = fetch(uLights, i * 4);
  vec4 b = fetch(uLights, i * 4 + 1);
  vec4 c = fetch(uLights, i * 4 + 2);
  vec4 e = fetch(uLights, i * 4 + 3);
  if (a.w < 0.5) { L = a.xyz; far = 1e30; return b.rgb; }
  vec3 way = a.xyz - p;
  far = max(length(way), 1e-3);
  L = way / far;
  float k = 1.0 / max(far * far, 0.01);
  if (b.w > 0.0) { float q = clamp(1.0 - pow(far / b.w, 4.0), 0.0, 1.0); k *= q * q; }
  if (a.w > 1.5) k *= smoothstep(c.w, e.x, dot(L, c.xyz));
  return b.rgb * k;
}
int pickLight(vec3 p, vec3 n, float beside, out vec3 E, out float share) {
  int chosen = -1;
  float total = beside;
  float own = 0.0;
  E = vec3(0.0);
  for (int i = 0; i < uLightCount; i++) {
    vec3 L;
    float far;
    vec3 e = lightFrom(i, p, L, far);
    float size = fetch(uLights, i * 4 + 3).y;
    float w = dot(e, vec3(0.333)) * max(dot(n, L) + min(size / min(far, 1e6), 1.0) * 0.5, 0.0);
    if (w <= 0.0) continue;
    total += w;
    if (rnd() * total < w) { chosen = i; E = e; own = w; }
  }
  share = chosen < 0 ? beside / max(total, 1e-9) : own / total;
  return chosen;
}
void aimLight(int i, vec3 p, out vec3 L, out float far) {
  vec4 a = fetch(uLights, i * 4);
  float size = fetch(uLights, i * 4 + 3).y;
  vec3 way = a.w < 0.5 ? a.xyz : a.xyz - p;
  float reach = length(way);
  vec3 dir = way / max(reach, 1e-6);
  float r = min(size, a.w < 0.5 ? 1e3 : reach * 0.9) * sqrt(rnd());
  float phi = 6.2831853 * rnd();
  vec3 t, b;
  frame(dir, t, b);
  vec3 to = (a.w < 0.5 ? dir : way) + (t * cos(phi) + b * sin(phi)) * r;
  far = a.w < 0.5 ? 1e30 : length(to);
  L = normalize(to);
}
vec3 reaches(int i, vec3 from, vec3 L, float far) {
  return fetch(uLights, i * 4 + 3).z > 0.5 ? shadow(from, L, far) : vec3(1.0);
}
uniform int uBeamCount;
uniform vec3 uBeamApex[${BEAMS_MOST}];
uniform vec3 uBeamAxis[${BEAMS_MOST}];
uniform vec3 uBeamColour[${BEAMS_MOST}];
uniform vec4 uBeamCone[${BEAMS_MOST}];
${BEAM_GLSL}
vec3 hazeOn(vec3 o, vec3 d, float far) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < uBeamCount; i++) {
    vec4 cone = uBeamCone[i];
    float from;
    float to;
    if (!beamSpan(o, d, uBeamApex[i], uBeamAxis[i], cone.x, cone.z, from, to)) continue;
    from = max(from, 0.0);
    to = min(to, far);
    if (to <= from) continue;
    vec3 p = o + d * mix(from, to, rnd());
    float bright = beamAt(p, uBeamApex[i], uBeamAxis[i], cone.x, cone.y, cone.z);
    if (bright <= 0.0) continue;
    vec3 way = uBeamApex[i] - p;
    float away = max(length(way), 1e-3);
    sum += uBeamColour[i] * shadow(p, way / away, away) * bright * (to - from) / cone.z * cone.w;
  }
  return min(sum, vec3(4.0));
}
vec4 floorSeen(vec3 p, vec4 back) {
  vec3 n = vec3(0.0, 1.0, 0.0);
  vec3 from = p + n * uEps;
  vec3 E;
  float share;
  float studio = dot(uSun, vec3(0.333)) * max(uSunDir.y, 0.0);
  int i = pickLight(from, n, uSkyLight + studio, E, share);
  float fade = 1.0 - smoothstep(uFloorSpan.z, uFloorSpan.w, distance(p.xz, uFloorSpan.xy));
  vec3 L;
  float far = 1e30;
  vec3 pool = vec3(0.0);
  float seen;
  if (i < 0) {
    L = rnd() * (uSkyLight + studio) < studio ? sunDir() : skyward(n);
    seen = dot(shadow(from, L, far), vec3(0.333));
  } else {
    aimLight(i, from, L, far);
    vec3 T = L.y > 0.0 ? reaches(i, from, L, far) : vec3(0.0);
    seen = dot(T, vec3(0.333));
    float kind = fetch(uLights, i * 4).w;
    pool = min(E * T * max(L.y, 0.0) * (kind < 0.5 ? ${FLOOR_SUN.toFixed(2)} : 1.0) * uPool / PI / max(share, 1e-4), vec3(4.0)) * fade;
  }
  float hide = fade * (1.0 - seen);
  float cover = max(hide, max(pool.r, max(pool.g, pool.b)));
  return vec4(back.rgb * (1.0 - hide) + pool, back.a + (1.0 - back.a) * clamp(cover, 0.0, 1.0));
}
vec3 lightsAt(vec3 p, vec3 n, vec3 ng, vec3 v, float nv, vec3 albedo, vec3 f0, float a) {
  vec3 E, L;
  float share, far;
  vec3 from = p + ng * uEps;
  int i = pickLight(from, n, 0.0, E, share);
  if (i < 0) return vec3(0.0);
  aimLight(i, from, L, far);
  float nl = dot(n, L);
  if (nl <= 0.0 || dot(ng, L) <= 0.0) return vec3(0.0);
  vec3 T = reaches(i, from, L, far);
  if (dot(T, vec3(1.0)) <= 0.0) return vec3(0.0);
  vec3 h = normalize(v + L);
  vec3 F = schlick(f0, max(dot(v, h), 0.0));
  vec3 spec = a <= 0.0 ? vec3(0.0) : F * ggxD(max(dot(n, h), 0.0), a) * g1(nl, a) * g1(nv, a) / (4.0 * nl * nv);
  return T * E * (albedo * (1.0 - F) / PI + spec) * nl / share;
}
`;

function texture(lights: SceneLights | undefined): { texture: THREE.DataTexture; count: number } {
  const lit = lights?.lit() ?? [];
  const shadows = lights?.settings().shadows !== 'off';
  const rows = Math.max(1, Math.ceil((lit.length * 4) / TEX_W));
  const data = new Float32Array(rows * TEX_W * 4);
  const at = new THREE.Vector3();
  const to = new THREE.Vector3();
  lit.forEach((l, i) => {
    const made = lampOf(l);
    const c = made.colour.multiplyScalar(made.strength * (lights?.exposure ?? 1));
    at.fromArray(l.scene.position);
    to.fromArray(l.scene.target).sub(at).negate();
    if (to.lengthSq() < 1e-12) to.set(0, 1, 0);
    to.normalize();
    const place = l.kind === 'sun' ? to : at;
    const kind = l.kind === 'sun' ? 0 : l.kind === 'point' ? 1 : 2;
    data.set([
      place.x, place.y, place.z, kind,
      c.r, c.g, c.b, made.distance,
      to.x, to.y, to.z, Math.cos(made.half),
      Math.cos(made.half * (1 - made.core)), made.radius, l.shadow && shadows ? 1 : 0, 0,
    ], i * 16);
  });
  const t = new THREE.DataTexture(data, TEX_W, rows, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return { texture: t, count: lit.length };
}

export interface TraceLook { uniforms: Record<string, THREE.IUniform>; dispose(): void }

export function traceLook(lights: SceneLights | undefined, sky: number, sphere: THREE.Sphere, pose: LensPose | null, camera: THREE.PerspectiveCamera, distance: number): TraceLook {
  const made = texture(lights);
  const flat = camera.projectionMatrix.elements[15] === 1;
  const opening = flat ? 0 : Math.max(0, pose?.opening ?? 0);
  return {
    uniforms: {
      ...beamUniforms(lights),
      uLights: { value: made.texture }, uLightCount: { value: made.count }, uSkyLight: { value: sky }, uPool: { value: made.count ? lights?.floorAlbedo() ?? 0 : 0 },
      uFloorSpan: { value: new THREE.Vector4(sphere.center.x, sphere.center.z, sphere.radius * FLOOR_NEAR, sphere.radius * FLOOR_FAR) },
      uLens: { value: opening / 2 }, uFocus: { value: Math.max(pose?.focus_distance || distance, 1) },
    },
    dispose: () => made.texture.dispose(),
  };
}
