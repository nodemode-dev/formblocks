import * as THREE from 'three';
import { TEX_W } from './bvh';
import { FINE_GLSL, picksOf } from './environment';
import type { SceneLights } from './scene-lights';
import { POLISH_GLSL } from './floor-mirror';
import { roughOf, STAGE_FAR, STAGE_NEAR } from './stage-floor';
import { SIDES_GLSL, type Surface } from './surface';

const FLAT_VIEW = Math.tan(THREE.MathUtils.degToRad(17));
const TIGHT = 0.98;
const LARGE = 1024;
const SMALL = 256;
/** With more materials than this in one picture, each is kept at half the size, so a card with little memory can still draw it. */
const MANY = 10;

/** The materials in a picture, each once, and where the parts that wear them stand. */
export class TraceSurfaces {
  private readonly list: Surface[] = [];
  private readonly places: number[] = [];

  idOf(surface: Surface): number {
    const at = this.list.indexOf(surface);
    return at >= 0 ? at + 1 : this.list.push(surface);
  }

  /** Keeps where a part stands, so a point on it can be brought back to the part's own axes. */
  stand(matrix: THREE.Matrix4, seed: number): number {
    const e = matrix.clone().invert().elements;
    const at = (row: number, column: number): number => e[column * 4 + row] ?? 0;
    for (let r = 0; r < 3; r++) this.places.push(at(r, 0), at(r, 1), at(r, 2), at(r, 3));
    this.places.push(...[1, 7.13, 17.71].map((k) => (seed * k) % 1), 0);
    return this.places.length / 16;
  }

  textures(): { uniforms: Record<string, THREE.IUniform>; dispose(): void } {
    const n = Math.max(1, this.list.length);
    const drawn = this.list.some((s) => s.material.drawn > 0 || s.material.fine > 0);
    const size = !this.list.length ? 1 : !drawn ? SMALL : this.list.length > MANY ? LARGE / 2 : LARGE;
    const layer = size * size * 4;
    const sheets = { albedo: new Uint8Array(layer * n), bump: new Uint8Array(layer * n), packed: new Uint8Array(layer * n) };
    const facts = new Float32Array(TEX_W * 4);
    this.list.forEach((s, i) => {
      const p = s.material.pixels(size);
      sheets.albedo.set(p.albedo, layer * i);
      sheets.bump.set(p.bump, layer * i);
      sheets.packed.set(p.packed, layer * i);
      const { spec, material: m } = s;
      facts.set([1 / Math.max(spec.size, 0.01), (spec.tint ?? 0) / 100, m.drawn || m.fine ? (spec.depth ?? 100) / 100 : 0, Math.max(m.mean, 0.02), m.gain, 0, 0, 0], i * 8);
    });
    const array = (data: Uint8Array, colour: boolean): THREE.DataArrayTexture => {
      const t = new THREE.DataArrayTexture(data, size, size, n);
      t.format = THREE.RGBAFormat;
      t.type = THREE.UnsignedByteType;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    const made = [array(sheets.albedo, true), array(sheets.bump, false), array(sheets.packed, false)] as const;
    const rows = Math.max(1, Math.ceil(this.places.length / 4 / TEX_W));
    const stands = new Float32Array(rows * TEX_W * 4);
    stands.set(this.places);
    const places = table(stands, TEX_W, rows);
    const about = table(facts, TEX_W, 1);
    return {
      uniforms: { uAlbedos: { value: made[0] }, uBumps: { value: made[1] }, uPackeds: { value: made[2] }, uPlaces: { value: places }, uSurfaces: { value: about } },
      dispose: () => { for (const t of [...made, places, about]) t.dispose(); },
    };
  }
}

function table(data: Float32Array, w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

export interface TraceStage {
  uniforms: Record<string, THREE.IUniform>;
  on: boolean;
  around: boolean;
  /** The environment's sun as a light of its own, when it is one small place: a photo has it in a few pixels, which would be found too seldom. */
  sun: { dir: THREE.Vector3; light: THREE.Color; cos: number } | null;
  dispose(): void;
}

/** The environment and the floor a picture is taken in, as the path tracer reads them. */
export function traceStage(scenes: SceneLights | undefined, flatLight: boolean, ask: { ground: boolean; shown: boolean }, sphere: THREE.Sphere, camera: THREE.PerspectiveCamera, surfaces: TraceSurfaces): TraceStage {
  const env = flatLight ? null : scenes?.surround.data ?? null;
  const sunny = env !== null && env.sun.tight > TIGHT;
  const picks = env ? picksOf(env, sunny ? env.over : Infinity) : null;
  const settings = scenes?.settings();
  const on = Boolean(ask.ground && scenes?.floorOn && settings);
  const floor = on ? scenes?.floorSurface ?? null : null;
  const r = Math.max(sphere.radius, 60);
  const none = table(new Float32Array(4), 1, 1);
  const flat = camera.projectionMatrix.elements[15] === 1;
  const gloss = (settings?.floor_gloss ?? 0) / 100;
  return {
    on, around: env !== null,
    sun: env && scenes && sunny ? { dir: scenes.surround.sunDir(env), light: env.sun.colour.clone().multiplyScalar(env.sun.power * scenes.surround.bright), cos: Math.max(0.5, Math.min(0.99999, 2 * env.sun.tight - 1)) } : null,
    uniforms: {
      uSky: { value: (sunny ? env?.soft : env?.full) ?? none }, uPicks: { value: picks?.picks ?? none }, uOdds: { value: picks?.odds ?? none },
      uFineSky: { value: env?.fine.sky ?? none }, uFineGain: { value: env?.fine.gain ?? none }, uFineWhite: { value: env?.fine.white ?? 1 },
      uOddsSize: { value: new THREE.Vector2(picks?.across ?? 1, picks?.down ?? 1) },
      uAround: { value: env ? 1 : 0 }, uAroundLight: { value: scenes?.surround.bright ?? 1 }, uTurn: { value: scenes?.surround.turn ?? 0 },
      uAroundShown: { value: env && ask.shown && settings?.background === 'environment' ? 1 : 0 },
      uFlatView: { value: flat ? new THREE.Vector2(FLAT_VIEW * camera.aspect, FLAT_VIEW) : new THREE.Vector2() },
      uStage: { value: on ? 1 : 0 },
      uStageSpan: { value: new THREE.Vector4(sphere.center.x, sphere.center.z, r * STAGE_NEAR, r * STAGE_FAR) },
      uStageFirst: { value: new THREE.Color(settings?.floor_colour ?? '#888888') }, uStageSecond: { value: new THREE.Color(settings?.floor_second ?? '#444444') },
      uStageKind: { value: new THREE.Vector4(settings?.floor === 'checker' ? 1 : 0, settings?.floor_size ?? 160, roughOf(gloss), floor ? surfaces.idOf(floor) : 0) },
    },
    dispose: () => { for (const t of [none, picks?.picks, picks?.odds]) t?.dispose(); },
  };
}

/** Everything about materials, environments and floors the tracer's main loop calls; `fetch`, `rnd` and `cosDir` are there before it. */
export const SURFACE_GLSL = `
precision highp sampler2DArray;
uniform sampler2DArray uAlbedos;
uniform sampler2DArray uBumps;
uniform sampler2DArray uPackeds;
uniform sampler2D uPlaces;
uniform sampler2D uSurfaces;
uniform sampler2D uSky;
uniform sampler2D uPicks;
uniform sampler2D uOdds;
uniform sampler2D uFineSky;
uniform sampler2D uFineGain;
uniform float uFineWhite;
uniform vec2 uOddsSize;
uniform float uAround;
uniform float uAroundLight;
uniform float uAroundShown;
uniform float uTurn;
uniform vec2 uFlatView;
uniform float uStage;
uniform vec4 uStageSpan;
uniform vec3 uStageFirst;
uniform vec3 uStageSecond;
uniform vec4 uStageKind;
${SIDES_GLSL}
${FINE_GLSL}
${POLISH_GLSL}
struct Skin { vec3 base; float rough; float metal; float shine; vec3 n; };
Skin wear(int surf, int place, vec3 p, vec3 n, vec3 own) {
  int s = surf - 1;
  vec4 lie = fetch(uSurfaces, s * 2);
  float gain = fetch(uSurfaces, s * 2 + 1).x;
  vec3 r0 = vec3(1.0, 0.0, 0.0), r1 = vec3(0.0, 1.0, 0.0), r2 = vec3(0.0, 0.0, 1.0);
  vec3 at = p;
  vec3 off = vec3(0.0);
  if (place > 0) {
    int k = (place - 1) * 4;
    vec4 a = fetch(uPlaces, k), b = fetch(uPlaces, k + 1), c = fetch(uPlaces, k + 2);
    r0 = a.xyz; r1 = b.xyz; r2 = c.xyz;
    at = vec3(dot(r0, p) + a.w, dot(r1, p) + b.w, dot(r2, p) + c.w);
    off = fetch(uPlaces, k + 3).xyz;
  }
  vec3 w, sd;
  vec2 ux, uy, uz;
  fbSides(at * lie.x + off, normalize(vec3(dot(r0, n), dot(r1, n), dot(r2, n))), w, sd, ux, uy, uz);
  float layer = float(s);
  vec3 base = vec3(0.0);
  vec4 pack = vec4(0.0);
  vec2 nx = vec2(0.0), ny = vec2(0.0), nz = vec2(0.0);
  if (w.x > 0.004) { base += textureLod(uAlbedos, vec3(ux, layer), 0.0).rgb * w.x; pack += textureLod(uPackeds, vec3(ux, layer), 0.0) * w.x; if (lie.z > 0.0) nx = textureLod(uBumps, vec3(ux, layer), 0.0).xy * 2.0 - 1.0; }
  if (w.y > 0.004) { base += textureLod(uAlbedos, vec3(uy, layer), 0.0).rgb * w.y; pack += textureLod(uPackeds, vec3(uy, layer), 0.0) * w.y; if (lie.z > 0.0) ny = textureLod(uBumps, vec3(uy, layer), 0.0).xy * 2.0 - 1.0; }
  if (w.z > 0.004) { base += textureLod(uAlbedos, vec3(uz, layer), 0.0).rgb * w.z; pack += textureLod(uPackeds, vec3(uz, layer), 0.0) * w.z; if (lie.z > 0.0) nz = textureLod(uBumps, vec3(uz, layer), 0.0).xy * 2.0 - 1.0; }
  base = min(base * gain, vec3(1.0));
  base = mix(base, min(own * dot(base, vec3(0.2126, 0.7152, 0.0722)) / lie.w, vec3(1.0)), lie.y);
  Skin k;
  k.base = min(base, vec3(0.96));
  k.rough = clamp(pack.g, 0.04, 1.0);
  k.metal = pack.b;
  k.shine = pack.a;
  k.n = n;
  if (lie.z > 0.0) {
    vec3 t = fbLean(w, sd, nx, ny, nz) * lie.z;
    k.n = normalize(n + r0 * t.x + r1 * t.y + r2 * t.z);
  }
  return k;
}
vec2 aroundAt(vec3 d) {
  return vec2(fract((atan(d.z, d.x) + uTurn) / 6.2831853 + 0.5), asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5);
}
vec3 aroundFrom(vec3 d) {
  if (uAround < 0.5) return fbEnv(d) * uEnvScale;
  return textureLod(uSky, aroundAt(d), 0.0).rgb * uAroundLight;
}
/** The place itself as it stands behind the model, from its large picture. */
vec3 aroundSeen(vec3 d) { return fbFine(uFineSky, uFineGain, uFineWhite, aroundAt(d)) * uAroundLight; }
ivec2 cellOf(vec3 d) { return clamp(ivec2(aroundAt(d) * uOddsSize), ivec2(0), ivec2(uOddsSize) - 1); }
float oddsOf(vec3 d) { return texelFetch(uOdds, cellOf(d), 0).x; }
/** The light from exactly the pixel the odds are of, so a small lamp gives the same whenever it is picked. */
vec3 aroundExact(vec3 d) { return texelFetch(uSky, cellOf(d), 0).rgb * uAroundLight; }
vec3 pickAround(out float odds) {
  vec2 cell = texelFetch(uPicks, ivec2(vec2(rnd(), rnd()) * 255.999), 0).xy;
  vec2 uv = cell + vec2(rnd(), rnd()) / uOddsSize;
  float lon = (uv.x - 0.5) * 6.2831853 - uTurn;
  float lat = (uv.y - 0.5) * PI;
  vec3 d = vec3(cos(lon) * cos(lat), sin(lat), sin(lon) * cos(lat));
  odds = oddsOf(d);
  return d;
}
/** A way up from the floor, as often as light comes from there. */
vec3 skyward(vec3 n) {
  if (uAround < 0.5) return cosDir(n);
  float odds;
  for (int i = 0; i < 8; i++) {
    vec3 d = pickAround(odds);
    if (d.y > 0.0 && rnd() < d.y) return d;
  }
  return cosDir(n);
}
float stageFade(vec3 p) { return smoothstep(uStageSpan.z, uStageSpan.w, distance(p.xz, uStageSpan.xy)); }
Skin stageSkin(vec3 p) {
  Skin k;
  k.n = vec3(0.0, 1.0, 0.0);
  int surf = int(uStageKind.w);
  if (surf > 0) return wear(surf, 0, p, k.n, uStageFirst);
  vec2 c = floor(p.xz / uStageKind.y);
  k.base = uStageKind.x > 0.5 && mod(c.x + c.y, 2.0) > 0.5 ? uStageSecond : uStageFirst;
  k.rough = uStageKind.z;
  k.metal = 0.0;
  k.shine = 0.0;
  return k;
}
`;
