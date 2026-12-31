import * as THREE from 'three';

/** A material on a part or the floor, as the engine keeps it: the preset, LDU to a tile, percent of the part's own colour, percent of its relief. */
export interface SurfaceSpec { id: string; size: number; tint?: number; depth?: number }

export type MapName = 'albedo' | 'normal' | 'roughness' | 'metallic' | 'ao' | 'emissive';

export interface SurfaceFacts {
  colour: string;
  /** How much brighter the material is than its picture, which is lit from one side. */
  gain: number;
  metal: boolean;
  rough: number;
  can_draw: boolean;
  drawn: { key: string; maps: Partial<Record<MapName, string>> } | null;
}

export interface SurfaceSource {
  facts(id: string): Promise<SurfaceFacts>;
  picture(id: string): Promise<ImageBitmap>;
  /** The small picture four times as large and sharp, as bright as the material is, with its relief; three bytes to a pixel, rows from the top. */
  sharpen(id: string, pixels: Uint8Array<ArrayBuffer>, width: number, height: number): Promise<{ picture: ImageBitmap; relief: ImageBitmap }>;
  map(key: string, file: string): Promise<ImageBitmap>;
  /** Has the maps drawn on this computer; only asked for when they can be. */
  draw(id: string): Promise<void>;
}

export const MADE = 'fbMade';
export const SEED = 'fbSeed';
const PICTURE_PX = 256;
const MAPS_PX = 1024;
const PLAIN_ROUGH = 0.55;
const SETTLE_MS = 60_000;
const LUMA = [0.2126, 0.7152, 0.0722] as const;

export const surfaceKey = (s: SurfaceSpec | null | undefined): string => (s ? `${s.id}|${s.size}|${s.tint ?? 0}|${s.depth ?? 100}` : '');

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** The same place on a material for a part whenever it is drawn, and another one for its twin, so copies do not look copied. */
export function seedOf(owner: string): number {
  let h = 2166136261;
  for (let i = 0; i < owner.length; i++) h = Math.imul(h ^ owner.charCodeAt(i), 16777619);
  return ((h >>> 0) % 4093) / 4093;
}

export interface SurfaceUniforms {
  fbAlbedo: THREE.IUniform<THREE.Texture>;
  fbBump: THREE.IUniform<THREE.Texture>;
  fbPacked: THREE.IUniform<THREE.Texture>;
  /** One over the size of a tile, the part's own colour in it, its relief, and the mean light it gives back. */
  fbLie: THREE.IUniform<THREE.Vector4>;
  /** The picture's gain, how rough and how much metal, and whether it can be drawn yet. */
  fbKind: THREE.IUniform<THREE.Vector4>;
}

/** Reads the finished pixels of one material for Render Image, `size` on a side, rows from the bottom up. */
export interface SurfacePixels { albedo: Uint8Array; bump: Uint8Array; packed: Uint8Array }

function dot(r: number, g: number, b: number, a = 255): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const FLAT = dot(128, 128, 255);
const GREY = dot(160, 160, 160);

function canvasOf(width: number, height = width): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('This window cannot make a 2D canvas for a material.');
  return [canvas, g];
}

function read(image: CanvasImageSource | null, size: number): Uint8ClampedArray | null {
  if (!image) return null;
  const [canvas, g] = canvasOf(size);
  g.drawImage(image, 0, 0, size, size);
  const data = g.getImageData(0, 0, size, size).data;
  canvas.width = canvas.height = 0;
  return data;
}

function tiling(t: THREE.Texture, colour: boolean, sharp: number): THREE.Texture {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = sharp;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function averageOf(data: Uint8ClampedArray, gain: number, out: THREE.Color): THREE.Color {
  const sum = [0, 0, 0];
  const step = (Math.floor(data.length / 4 / 4096) | 1) * 4;
  let n = 0;
  for (let i = 0; i < data.length; i += step, n++) for (let k = 0; k < 3; k++) sum[k] = (sum[k] ?? 0) + Math.min(1, toLinear((data[i + k] ?? 0) / 255) * gain);
  return out.setRGB((sum[0] ?? 0) / n, (sum[1] ?? 0) / n, (sum[2] ?? 0) / n);
}

const lightOf = (c: THREE.Color): number => c.r * LUMA[0] + c.g * LUMA[1] + c.b * LUMA[2];

/** One preset: its picture first, and the full maps in the picture's place once they are there. */
class Material {
  albedo: THREE.Texture = GREY;
  bump: THREE.Texture = FLAT;
  packed: THREE.Texture = GREY;
  gain = 1;
  rough = PLAIN_ROUGH;
  metal = 0;
  mean = 0.35;
  /** The average colour, linear, for light that comes off the material without its pattern. */
  hue = new THREE.Color(0.35, 0.35, 0.35);
  /** Whether some of it glows by itself, as lava does. */
  shines = false;
  live = false;
  /** How deep the maps are: 0 while only the picture shows. */
  drawn = 0;
  /** How many pixels the sharp picture has on a side, 0 until it is here. */
  fine = 0;
  readonly shown: Promise<void>;
  /** The best there is of it on this computer is shown. */
  settled: Promise<unknown> = Promise.resolve();
  private readonly users = new Set<(m: Material) => void>();

  constructor(readonly id: string, private readonly source: SurfaceSource, private readonly sharp: number, private readonly changed: () => void) {
    this.shown = this.load();
  }

  watch(fn: (m: Material) => void): () => void {
    this.users.add(fn);
    fn(this);
    return () => { this.users.delete(fn); };
  }

  get watched(): boolean { return this.users.size > 0; }

  private tell(): void {
    for (const fn of this.users) fn(this);
    this.changed();
  }

  private async load(): Promise<void> {
    let facts: SurfaceFacts;
    try { facts = await this.source.facts(this.id); } catch { return; }
    this.rough = facts.rough;
    if (facts.drawn && (await this.takeMaps(facts.drawn))) return;
    const small = await this.takePicture(facts);
    const sharp = small ? this.takeSharp(small).catch(() => undefined) : Promise.resolve();
    this.settled = sharp;
    if (facts.can_draw) void sharp.then(() => this.drawMaps());
  }

  private async drawMaps(): Promise<void> {
    try {
      await this.source.draw(this.id);
      const facts = await this.source.facts(this.id);
      if (facts.drawn) await this.takeMaps(facts.drawn);
    } catch { /* the picture stays */ }
  }

  /** Puts the sharpened picture and the relief read off it in the small one's place, both at once. */
  private async takeSharp(small: ImageData): Promise<void> {
    const { width, height, data } = small;
    const pixels = new Uint8Array(width * height * 3);
    for (let i = 0; i < width * height; i++) for (let k = 0; k < 3; k++) pixels[i * 3 + k] = data[i * 4 + k] ?? 0;
    const { picture, relief } = await this.source.sharpen(this.id, pixels, width, height);
    const [albedo, bump] = [picture, relief].map((image, i) => {
      const [canvas, g] = canvasOf(image.width, image.height);
      g.drawImage(image, 0, 0);
      image.close();
      return tiling(new THREE.CanvasTexture(canvas), i === 0, this.sharp);
    });
    const old = this.albedo;
    this.albedo = albedo ?? old;
    this.bump = bump ?? FLAT;
    this.gain = 1;
    this.fine = width * 4;
    this.tell();
    if (old !== GREY && old !== this.albedo) old.dispose();
  }

  /** Shows the picture that comes with FormBlocks, and answers its tile at its own size, to be sharpened. */
  private async takePicture(facts: SurfaceFacts): Promise<ImageData | null> {
    this.gain = facts.gain;
    this.metal = facts.metal ? 1 : 0;
    const [canvas, g] = canvasOf(PICTURE_PX);
    let small: ImageData | null = null;
    try {
      const picture = await this.source.picture(this.id);
      const side = Math.min(picture.width / 2, picture.height);
      const from = picture.width - side;
      g.drawImage(picture, from + 2, 1, side - 3, side - 2, 0, 0, PICTURE_PX, PICTURE_PX);
      const across = Math.min(Math.floor(side - 3), PICTURE_PX);
      const [own, o] = canvasOf(across, Math.min(Math.floor(side - 2), PICTURE_PX));
      o.drawImage(picture, from + 2, 1, side - 3, side - 2, 0, 0, own.width, own.height);
      small = o.getImageData(0, 0, own.width, own.height);
      own.width = own.height = 0;
      picture.close();
    } catch {
      this.gain = 1;
      g.fillStyle = facts.colour;
      g.fillRect(0, 0, PICTURE_PX, PICTURE_PX);
    }
    this.mean = lightOf(averageOf(g.getImageData(0, 0, PICTURE_PX, PICTURE_PX).data, this.gain, this.hue));
    this.albedo = tiling(new THREE.CanvasTexture(canvas), true, this.sharp);
    this.live = true;
    this.tell();
    return small;
  }

  private async takeMaps(made: NonNullable<SurfaceFacts['drawn']>): Promise<boolean> {
    const wanted: MapName[] = ['albedo', 'normal', 'roughness', 'metallic', 'ao', 'emissive'];
    const [albedo, normal, roughness, metallic, ao, emissive] = await Promise.all(wanted.map(async (name) => {
      const file = made.maps[name];
      return file ? this.source.map(made.key, file).catch(() => null) : null;
    }));
    if (!albedo) return false;
    const size = Math.min(albedo.width, MAPS_PX);
    const [canvas, g] = canvasOf(size);
    g.drawImage(albedo, 0, 0, size, size);
    const colour = g.getImageData(0, 0, size, size);
    const parts = [ao, roughness, metallic, emissive].map((m) => read(m ?? null, size));
    const shine = parts[3];
    const packed = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const from = (y * size + x) * 4;
        const to = ((size - 1 - y) * size + x) * 4;
        packed[to] = parts[0]?.[from] ?? 255;
        packed[to + 1] = parts[1]?.[from] ?? Math.round(PLAIN_ROUGH * 255);
        packed[to + 2] = parts[2]?.[from] ?? 0;
        if (!shine) continue;
        const most = Math.max(shine[from] ?? 0, shine[from + 1] ?? 0, shine[from + 2] ?? 0);
        packed[to + 3] = most;
        if (most < 8) continue;
        const k = most / 255;
        for (let c = 0; c < 3; c++) colour.data[from + c] = (colour.data[from + c] ?? 0) * (1 - k) + (shine[from + c] ?? 0);
      }
    }
    g.putImageData(colour, 0, 0);
    this.mean = lightOf(averageOf(colour.data, 1, this.hue));
    this.shines = Boolean(shine?.some((v, i) => i % 4 < 3 && v > 24));
    const old = [this.albedo, this.bump, this.packed];
    this.gain = 1;
    this.albedo = tiling(new THREE.CanvasTexture(canvas), true, this.sharp);
    if (normal) {
      const [relief, r] = canvasOf(size);
      r.drawImage(normal, 0, 0, size, size);
      this.bump = tiling(new THREE.CanvasTexture(relief), false, this.sharp);
    }
    const p = new THREE.DataTexture(packed, size, size, THREE.RGBAFormat);
    this.packed = tiling(p, false, this.sharp);
    this.drawn = size;
    this.live = true;
    for (const m of [albedo, normal, roughness, metallic, ao, emissive]) m?.close();
    this.tell();
    for (const t of old) if (t !== FLAT && t !== GREY) t.dispose();
    return true;
  }

  pixels(size: number): SurfacePixels {
    const upright = (image: CanvasImageSource | null, plain: readonly number[]): Uint8Array => {
      const out = new Uint8Array(size * size * 4);
      const data = read(image, size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size * 4; x++) out[(size - 1 - y) * size * 4 + x] = data ? (data[y * size * 4 + x] ?? 0) : (plain[x % 4] ?? 0);
      }
      return out;
    };
    const image = (t: THREE.Texture): CanvasImageSource | null => (t instanceof THREE.CanvasTexture ? (t.image as HTMLCanvasElement) : null);
    const packed = new Uint8Array(size * size * 4);
    const own = this.drawn ? (this.packed.image as { data: Uint8Array }).data : null;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const to = (y * size + x) * 4;
        const from = own ? (Math.floor((y * this.drawn) / size) * this.drawn + Math.floor((x * this.drawn) / size)) * 4 : 0;
        packed[to] = own?.[from] ?? 255;
        packed[to + 1] = own?.[from + 1] ?? Math.round(this.rough * 255);
        packed[to + 2] = own?.[from + 2] ?? this.metal * 255;
        packed[to + 3] = own?.[from + 3] ?? 0;
      }
    }
    return { albedo: upright(image(this.albedo), [160, 160, 160, 255]), bump: upright(image(this.bump), [128, 128, 255, 255]), packed };
  }

  dispose(): void {
    for (const t of [this.albedo, this.bump, this.packed]) if (t !== FLAT && t !== GREY) t.dispose();
  }
}

/** A material laid down at one size, tint and depth: what a shader is given for it. */
export class Surface {
  readonly uniforms: SurfaceUniforms;
  private readonly leave: () => void;

  constructor(readonly spec: SurfaceSpec, readonly material: Material) {
    this.uniforms = {
      fbAlbedo: { value: material.albedo }, fbBump: { value: material.bump }, fbPacked: { value: material.packed },
      fbLie: { value: new THREE.Vector4() }, fbKind: { value: new THREE.Vector4() },
    };
    this.leave = material.watch((m) => {
      const u = this.uniforms;
      u.fbAlbedo.value = m.albedo;
      u.fbBump.value = m.bump;
      u.fbPacked.value = m.packed;
      this.lie(spec);
      u.fbKind.value.set(m.gain, m.drawn ? -1 : m.rough, m.metal, m.live ? 1 : 0);
    });
  }

  lie(spec: SurfaceSpec): void {
    this.uniforms.fbLie.value.set(1 / Math.max(spec.size, 0.01), (spec.tint ?? 0) / 100, (spec.depth ?? 100) / 100, Math.max(this.material.mean, 0.02));
  }

  get ready(): Promise<void> { return this.material.shown; }

  dispose(): void { this.leave(); }
}

export class Surfaces {
  private readonly materials = new Map<string, Material>();
  private readonly laid = new Map<string, Surface>();

  constructor(private readonly source: SurfaceSource, private readonly sharp: number, private readonly changed: () => void) {}

  private material(id: string): Material {
    let m = this.materials.get(id);
    if (!m) this.materials.set(id, (m = new Material(id, this.source, this.sharp, this.changed)));
    return m;
  }

  of(spec: SurfaceSpec): Surface {
    const key = surfaceKey(spec);
    let s = this.laid.get(key);
    if (!s) this.laid.set(key, (s = new Surface(spec, this.material(spec.id))));
    return s;
  }

  /** Has a material's picture here before it is put on, so nothing shows half of the change. */
  load(id: string): Promise<void> { return this.material(id).shown; }

  /** Waits until everything in use is as sharp as it gets by itself, but not for ever. */
  async settled(): Promise<void> {
    const used = [...this.materials.values()].filter((m) => m.watched);
    await Promise.race([
      Promise.all(used.map((m) => m.shown.then(() => m.settled))),
      new Promise((done) => window.setTimeout(done, SETTLE_MS)),
    ]);
  }

  /** Reads the material again, after its recipe or its maps changed. */
  forget(id: string): void {
    const m = this.materials.get(id);
    if (!m) return;
    this.materials.delete(id);
    const gone = [...this.laid].filter(([, s]) => s.material === m);
    for (const [key, s] of gone) { s.dispose(); this.laid.delete(key); }
    m.dispose();
  }

  /** What the floor is made of, kept whatever the parts wear. */
  held: Surface | null = null;

  /** Lets go of the textures nothing uses, all but the ones used last. */
  prune(used: Set<string>, keep = 12): void {
    for (const [key, s] of this.laid) if (!used.has(key) && s !== this.held) { s.dispose(); this.laid.delete(key); }
    const idle = [...this.materials.values()].filter((m) => !m.watched && m.live);
    for (const m of idle.slice(0, Math.max(0, idle.length - keep))) { m.dispose(); this.materials.delete(m.id); }
  }

  dispose(): void {
    for (const s of this.laid.values()) s.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.laid.clear();
    this.materials.clear();
  }
}

/** Off while a step page of the instructions is drawn: there every part shows the colour it is looked for by. */
export const surfacesShown = { value: 1 };

interface Shader { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }

/** Where a point on a surface lies in a material seen from three sides, and which side counts for how much. */
export const SIDES_GLSL = `
void fbSides(vec3 at, vec3 up, out vec3 w, out vec3 s, out vec2 ux, out vec2 uy, out vec2 uz) {
  w = pow(abs(up), vec3(8.0));
  w /= max(dot(w, vec3(1.0)), 1e-6);
  s = vec3(up.x < 0.0 ? -1.0 : 1.0, up.y < 0.0 ? -1.0 : 1.0, up.z < 0.0 ? -1.0 : 1.0);
  ux = vec2(-s.x * at.z, at.y);
  uy = vec2(at.x, -s.y * at.z);
  uz = vec2(s.z * at.x, at.y);
}
vec3 fbLean(vec3 w, vec3 s, vec2 nx, vec2 ny, vec2 nz) {
  return w.x * vec3(0.0, nx.y, -s.x * nx.x) + w.y * vec3(ny.x, 0.0, -s.y * ny.y) + w.z * vec3(s.z * nz.x, nz.y, 0.0);
}
vec3 fbSeeded(float seed) { return fract(seed * vec3(1.0, 7.13, 17.71)); }
`;

/** Lays a material on a part in the part's own axes, so it needs no texture coordinates and moves with the part. */
export function surfaceGlsl(shader: Shader, surface: Surface, real: boolean): void {
  Object.assign(shader.uniforms, surface.uniforms, { fbShown: surfacesShown });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
attribute float ${MADE};
attribute float ${SEED};
uniform vec4 fbLie;
varying vec4 vFbAt;
varying vec3 vFbUp;
varying vec3 vFbX;
varying vec3 vFbY;
varying vec3 vFbZ;
${SIDES_GLSL}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vFbAt = vec4(position * fbLie.x + fbSeeded(${SEED}), ${MADE});
vFbUp = normal;
mat3 fbTurn = normalMatrix;
#ifdef USE_INSTANCING
mat3 fbOwnTurn = mat3(instanceMatrix);
fbOwnTurn[0] /= dot(fbOwnTurn[0], fbOwnTurn[0]);
fbOwnTurn[1] /= dot(fbOwnTurn[1], fbOwnTurn[1]);
fbOwnTurn[2] /= dot(fbOwnTurn[2], fbOwnTurn[2]);
fbTurn = normalMatrix * fbOwnTurn;
#endif
vFbX = fbTurn[0];
vFbY = fbTurn[1];
vFbZ = fbTurn[2];`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
uniform sampler2D fbAlbedo;
uniform sampler2D fbBump;
uniform sampler2D fbPacked;
uniform vec4 fbLie;
uniform vec4 fbKind;
uniform float fbShown;
varying vec4 vFbAt;
varying vec3 vFbUp;
varying vec3 vFbX;
varying vec3 vFbY;
varying vec3 vFbZ;
${SIDES_GLSL}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
float fbOn = step(0.5, vFbAt.w) * fbKind.w * fbShown;
vec3 fbW;
vec3 fbS;
vec2 fbUx;
vec2 fbUy;
vec2 fbUz;
fbSides(vFbAt.xyz, normalize(vFbUp), fbW, fbS, fbUx, fbUy, fbUz);
vec4 fbPack = texture2D(fbPacked, fbUx) * fbW.x + texture2D(fbPacked, fbUy) * fbW.y + texture2D(fbPacked, fbUz) * fbW.z;
if (fbKind.y >= 0.0) fbPack = vec4(1.0, fbKind.y, fbKind.z, 0.0);
vec3 fbBase = (texture2D(fbAlbedo, fbUx).rgb * fbW.x + texture2D(fbAlbedo, fbUy).rgb * fbW.y + texture2D(fbAlbedo, fbUz).rgb * fbW.z) * fbKind.x;
fbBase = min(fbBase, vec3(1.0));
fbBase = mix(fbBase, min(vColor.rgb * dot(fbBase, vec3(${LUMA.join(', ')})) / fbLie.w, vec3(1.0)), fbLie.y);
fbOwn = mix(fbOwn, fbBase, fbOn);
fbShine = max(fbShine, fbPack.a * fbOn);
diffuseColor.rgb = mix(diffuseColor.rgb, fbBase * mix(1.0, fbPack.r, 0.8), fbOn);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
vec2 fbNx = texture2D(fbBump, fbUx).xy * 2.0 - 1.0;
vec2 fbNy = texture2D(fbBump, fbUy).xy * 2.0 - 1.0;
vec2 fbNz = texture2D(fbBump, fbUz).xy * 2.0 - 1.0;
vec3 fbTilt = fbLean(fbW, fbS, fbNx, fbNy, fbNz);
normal = normalize(normal + (vFbX * fbTilt.x + vFbY * fbTilt.y + vFbZ * fbTilt.z) * fbLie.z * fbOn * faceDirection);`);
  shader.fragmentShader = real
    ? shader.fragmentShader.replace('#include <normal_fragment_begin>', `roughnessFactor = mix(roughnessFactor, clamp(fbPack.g, 0.04, 1.0), fbOn);
metalnessFactor = mix(metalnessFactor, fbPack.b, fbOn);
#include <normal_fragment_begin>`)
    : shader.fragmentShader.replace('#include <specularmap_fragment>', `#include <specularmap_fragment>
specularStrength = mix(specularStrength, 1.6 * (1.0 - fbPack.g) * (1.0 - fbPack.g) + 2.0 * fbPack.b * (1.0 - fbPack.g), fbOn);`);
}
