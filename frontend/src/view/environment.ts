import * as THREE from 'three';
import { NEUTRAL_GLSL } from './env-light';

/** The light a part gets on average from the studio, in the view's own units; every environment is brought to it, so choosing one changes the light and not the exposure. */
const USUAL = 2.4;
/** Not the whole way, so a night stays darker than a noon. */
const TOWARDS = 0.88;
/** A place this many times brighter than the rest counts as a lamp or a sun and is drawn as a light that casts shadows. */
const SUN_OVER = 9;
const SUN_SHARE = 0.07;
/** Under a covered sky a little of the light still comes from above, or parts would have no shape in the plain view. */
const VEILED = [0.3, 1, 0.4] as const;
const VEILED_SHARE = 0.22;
const LUMA = [0.2126, 0.7152, 0.0722] as const;
const PICKS = 256;
const KEPT = 2;

export interface EnvLight {
  id: string;
  /** What falls on a face that looks up and on one that looks down. */
  up: THREE.Color;
  down: THREE.Color;
  /** The brightest place as a light of its own: where it is, its colour, how much it gives, and how tight it is, 1 for a point and 0 for none at all. */
  sun: { dir: THREE.Vector3; colour: THREE.Color; power: number; tight: number };
  horizon: THREE.Color;
  zenith: THREE.Color;
}

/** A photographed place as it comes: the large picture and a small one, upside down, how many 16ths of a doubling brighter each place is, and the light of white in it. */
export interface EnvSource { sky: ImageBitmap; small: ImageBitmap; gain: ImageBitmap; level: number }

/** The picture behind the model, sharp: `sky` times two to the `gain`, times `white`. */
export interface FineSky { sky: THREE.Texture; gain: THREE.Texture; white: number }

/** `full` is the picture as taken, `soft` the same without what its sun has over `over`, for where the sun is a light of its own. */
export interface EnvData extends EnvLight { width: number; height: number; full: THREE.DataTexture; soft: THREE.DataTexture; over: number; pixels: Float32Array; fine: FineSky }

const half = THREE.DataUtils.toHalfFloat;

function sheet(pixels: Float32Array, width: number, height: number, most: number): THREE.DataTexture {
  const out = new Uint16Array(width * height * 4);
  const one = half(1);
  for (let i = 0; i < width * height; i++) {
    const r = pixels[i * 3] ?? 0;
    const g = pixels[i * 3 + 1] ?? 0;
    const b = pixels[i * 3 + 2] ?? 0;
    const l = r * LUMA[0] + g * LUMA[1] + b * LUMA[2];
    const k = l > most ? most / l : 1;
    out[i * 4] = half(Math.min(r * k, 60000));
    out[i * 4 + 1] = half(Math.min(g * k, 60000));
    out[i * 4 + 2] = half(Math.min(b * k, 60000));
    out[i * 4 + 3] = one;
  }
  const t = new THREE.DataTexture(out, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

const GAIN_STEP = 16;
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
const BRIGHTER = Float32Array.from({ length: 256 }, (_, i) => 2 ** (i / GAIN_STEP));

function pixelsOf(image: ImageBitmap): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('This window cannot read the picture of an environment.');
  g.drawImage(image, 0, 0);
  const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = canvas.height = 0;
  return data;
}

function skyTexture(image: ImageBitmap): THREE.Texture {
  const t = new THREE.Texture(image);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

function gainTexture(stops: Uint8ClampedArray, width: number, height: number): THREE.Texture {
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) out[i] = stops[i * 4] ?? 0;
  const t = new THREE.DataTexture(out, width, height, THREE.RedFormat);
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** The light of the sharp picture at a place on it. */
export const FINE_GLSL = `
vec3 fbFine(sampler2D sky, sampler2D gain, float white, vec2 at) {
  return texture2D(sky, at).rgb * exp2(texture2D(gain, at).r * ${(255 / GAIN_STEP).toFixed(4)}) * white;
}`;

/** Reads a photographed place and works out what it lights: rows from the ground up, colours brought to the usual brightness. */
export function readEnvironment(id: string, photo: EnvSource): EnvData {
  const { width, height } = photo.gain;
  const seen = pixelsOf(photo.small);
  const stops = pixelsOf(photo.gain);
  const pixels = new Float32Array(width * height * 3);
  let sum = 0;
  let around = 0;
  const solid = (y: number): number => Math.cos(((y + 0.5) / height - 0.5) * Math.PI) * (Math.PI / height) * ((2 * Math.PI) / width);
  for (let y = 0; y < height; y++) {
    const w = solid(y);
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4;
      const to = (y * width + x) * 3;
      const bright = photo.level * (BRIGHTER[stops[from] ?? 0] ?? 1);
      let l = 0;
      for (let k = 0; k < 3; k++) {
        const v = (LINEAR[seen[from + k] ?? 0] ?? 0) * bright;
        pixels[to + k] = v;
        l += v * (LUMA[k] ?? 0);
      }
      sum += l * w;
      around += w;
    }
  }
  const mean = sum / around;
  const scale = (USUAL / Math.PI / Math.max(mean, 1e-6)) ** TOWARDS;
  const over = mean * scale * SUN_OVER;
  const up = [0, 0, 0];
  const down = [0, 0, 0];
  const lamp = [0, 0, 0];
  const at = new THREE.Vector3();
  const band = (from: number, to: number): THREE.Color => {
    const c = [0, 0, 0];
    let n = 0;
    for (let y = Math.floor(from * height); y < Math.floor(to * height); y++) for (let x = 0; x < width; x += 4, n++) for (let k = 0; k < 3; k++) c[k] = (c[k] ?? 0) + Math.min(pixels[(y * width + x) * 3 + k] ?? 0, over);
    return new THREE.Color((c[0] ?? 0) / n, (c[1] ?? 0) / n, (c[2] ?? 0) / n);
  };
  let given = 0;
  for (let y = 0; y < height; y++) {
    const lat = ((y + 0.5) / height - 0.5) * Math.PI;
    const w = solid(y);
    const tall = Math.sin(lat);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const r = (pixels[i] = (pixels[i] ?? 0) * scale);
      const g = (pixels[i + 1] = (pixels[i + 1] ?? 0) * scale);
      const b = (pixels[i + 2] = (pixels[i + 2] ?? 0) * scale);
      const l = r * LUMA[0] + g * LUMA[1] + b * LUMA[2];
      const extra = l > over ? (l - over) / l : 0;
      const side = tall >= 0 ? up : down;
      const c = [r, g, b];
      for (let k = 0; k < 3; k++) side[k] = (side[k] ?? 0) + (c[k] ?? 0) * (1 - extra) * Math.abs(tall) * w;
      if (!extra) continue;
      const lon = ((x + 0.5) / width - 0.5) * 2 * Math.PI;
      const flat = Math.cos(lat);
      const e = l * extra * w;
      given += e;
      at.x += Math.cos(lon) * flat * e;
      at.y += tall * e;
      at.z += Math.sin(lon) * flat * e;
      for (let k = 0; k < 3; k++) lamp[k] = (lamp[k] ?? 0) + (c[k] ?? 0) * extra * w;
    }
  }
  const all = given + ((up[0] ?? 0) + (up[1] ?? 0) + (up[2] ?? 0)) / 3;
  const together = given > 0 ? at.length() / given : 0;
  const most = Math.max(...lamp, 1e-6);
  const shines = given / Math.max(all, 1e-6) > SUN_SHARE && together > 0.35;
  const above = Math.max(...up, 1e-6);
  photo.small.close();
  photo.gain.close();
  return {
    fine: { sky: skyTexture(photo.sky), gain: gainTexture(stops, width, height), white: photo.level * scale },
    id, width, height, pixels,
    up: new THREE.Color(...(up as [number, number, number])),
    down: new THREE.Color(...(down as [number, number, number])),
    sun: shines
      ? { dir: at.normalize(), colour: new THREE.Color((lamp[0] ?? 0) / most, (lamp[1] ?? 0) / most, (lamp[2] ?? 0) / most), power: most * together, tight: together }
      : { dir: new THREE.Vector3(...VEILED).normalize(), colour: new THREE.Color((up[0] ?? 0) / above, (up[1] ?? 0) / above, (up[2] ?? 0) / above), power: above * VEILED_SHARE, tight: 0 },
    over,
    horizon: band(0.46, 0.54), zenith: band(0.8, 1),
    full: sheet(pixels, width, height, Infinity),
    soft: sheet(pixels, width, height, shines ? over : Infinity),
  };
}

/** Where Render Image looks for the light first: places drawn by how bright they are, and how likely each one is. */
export function picksOf(env: EnvData, most = Infinity): { picks: THREE.DataTexture; odds: THREE.DataTexture; across: number; down: number } {
  const { width: across, height: rows } = env;
  const light = new Float32Array(across * rows);
  const room = new Float32Array(rows);
  let sum = 0;
  for (let y = 0; y < rows; y++) {
    room[y] = Math.cos(((y + 0.5) / rows - 0.5) * Math.PI) * (Math.PI / rows) * ((2 * Math.PI) / across);
    for (let x = 0; x < across; x++) {
      const i = (y * across + x) * 3;
      const l = (env.pixels[i] ?? 0) * LUMA[0] + (env.pixels[i + 1] ?? 0) * LUMA[1] + (env.pixels[i + 2] ?? 0) * LUMA[2];
      const e = Math.min(l, most) * (room[y] ?? 0);
      light[y * across + x] = e;
      sum += e;
    }
  }
  const odds = new Float32Array(across * rows);
  const chance = new Float32Array(across * rows);
  for (let i = 0; i < light.length; i++) {
    const own = room[Math.floor(i / across)] ?? 0;
    const p = 0.9 * ((light[i] ?? 0) / Math.max(sum, 1e-9)) + 0.1 * (own / (4 * Math.PI));
    chance[i] = p;
    odds[i] = p / Math.max(own, 1e-9);
  }
  const picks = new Float32Array(PICKS * PICKS * 4);
  const n = PICKS * PICKS;
  let gone = 0;
  let cell = 0;
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  let seed = 9176;
  for (let i = n - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    const j = seed % (i + 1);
    const was = order[i] ?? 0;
    order[i] = order[j] ?? 0;
    order[j] = was;
  }
  for (let i = 0; i < n; i++) {
    const wanted = (i + 0.5) / n;
    while (cell < chance.length - 1 && gone + (chance[cell] ?? 0) < wanted) gone += chance[cell++] ?? 0;
    const to = (order[i] ?? 0) * 4;
    picks[to] = (cell % across) / across;
    picks[to + 1] = Math.floor(cell / across) / rows;
  }
  const texture = (data: Float32Array, w: number, h: number): THREE.DataTexture => {
    const t = new THREE.DataTexture(data, w, h, data.length === w * h ? THREE.RedFormat : THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  };
  return { picks: texture(picks, PICKS, PICKS), odds: texture(odds, across, rows), across, down: rows };
}

const vertex = `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

const fragment = `
uniform sampler2D uSky;
uniform sampler2D uGain;
uniform float uWhite;
uniform mat4 uUnproject;
uniform mat4 uWorld;
uniform float uTurn;
uniform float uLight;
uniform vec4 uFlat;
varying vec2 vNdc;
${NEUTRAL_GLSL}
${FINE_GLSL}
void main() {
  vec3 d;
  if (uFlat.x > 0.0) d = vec3((vNdc - uFlat.zw) * uFlat.xy, -1.0);
  else {
    vec4 far = uUnproject * vec4(vNdc, 1.0, 1.0);
    d = far.xyz / far.w;
  }
  d = normalize(mat3(uWorld) * d);
  float u = (atan(d.z, d.x) + uTurn) / 6.2831853 + 0.5;
  float v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5;
  gl_FragColor = vec4(fbNeutral(fbFine(uSky, uGain, uWhite, vec2(u, v)) * uLight), 1.0);
  #include <colorspace_fragment>
}
`;

const FLAT_VIEW = Math.tan(THREE.MathUtils.degToRad(17));

/** The chosen environment: its light, its picture behind the model, and the one still on its way, which takes over when it is all here. */
export class Surround {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  data: EnvData | null = null;
  turn = 0;
  light = 1;
  /** The light with the scene's exposure in it. */
  bright = 1;
  private wanted = '';
  private readonly had = new Map<string, Promise<EnvData>>();
  private readonly soft = new WeakMap<EnvData, THREE.WebGLRenderTarget>();

  constructor(private readonly source: (id: string) => Promise<EnvSource>, private readonly changed: () => void) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { uSky: { value: null }, uGain: { value: null }, uWhite: { value: 1 }, uUnproject: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() }, uTurn: { value: 0 }, uLight: { value: 1 }, uFlat: { value: new THREE.Vector4() } },
    }));
    this.mesh.name = 'surround';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (_r, _s, camera) => {
      const u = this.mesh.material.uniforms;
      const p = camera.projectionMatrix.elements;
      const flat = p[15] === 1;
      (u['uUnproject']!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
      (u['uWorld']!.value as THREE.Matrix4).copy(camera.matrixWorld);
      const tall = (camera.userData.half as number | undefined) || 1 / (p[5] ?? 1);
      (u['uFlat']!.value as THREE.Vector4).set(flat ? FLAT_VIEW / (tall * (p[0] ?? 1)) : 0, FLAT_VIEW / (tall * (p[5] ?? 1)), p[12] ?? 0, p[13] ?? 0);
      u['uSky']!.value = this.data?.fine.sky ?? null;
      u['uGain']!.value = this.data?.fine.gain ?? null;
      u['uWhite']!.value = this.data?.fine.white ?? 1;
      u['uTurn']!.value = this.turn;
      u['uLight']!.value = this.bright;
      this.mesh.material.uniformsNeedUpdate = true;
    };
  }

  /** Asks for an environment; what is there stays until the new one can be shown whole. */
  want(id: string, turn: number, light: number): void {
    this.turn = THREE.MathUtils.degToRad(turn);
    this.light = light;
    if (id === this.wanted) return;
    this.wanted = id;
    if (!id) { this.data = null; return; }
    void this.load(id).then((made) => {
      if (this.wanted !== id) return;
      this.data = made;
      this.changed();
    }, () => { if (this.wanted === id) { this.wanted = ''; this.data = null; this.changed(); } });
  }

  load(id: string): Promise<EnvData> {
    let made = this.had.get(id);
    if (!made) {
      made = this.source(id).then((given) => readEnvironment(id, given));
      made.catch(() => this.had.delete(id));
      this.had.set(id, made);
      for (const [old, gone] of [...this.had].slice(0, -KEPT)) {
        if (old === this.wanted || old === this.data?.id) continue;
        this.had.delete(old);
        void gone.then((d) => this.free(d), () => undefined);
      }
    }
    return made;
  }

  /** Waits for what was asked for, so a picture never has the light before. */
  get ready(): Promise<unknown> { return this.wanted ? this.load(this.wanted).catch(() => null) : Promise.resolve(); }

  /** Where the sun or the brightest lamp stands, turned with the rest. */
  sunDir(data: EnvData): THREE.Vector3 {
    return data.sun.dir.clone().applyAxisAngle(UP, this.turn);
  }

  reflections(renderer: THREE.WebGLRenderer): THREE.Texture | null {
    if (!this.data) return null;
    let made = this.soft.get(this.data);
    if (!made) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      made = pmrem.fromEquirectangular(this.data.soft);
      pmrem.dispose();
      this.soft.set(this.data, made);
    }
    return made.texture;
  }

  private free(d: EnvData): void {
    d.full.dispose();
    d.soft.dispose();
    d.fine.sky.dispose();
    (d.fine.sky.image as ImageBitmap).close();
    d.fine.gain.dispose();
    this.soft.get(d)?.dispose();
  }

  dispose(): void {
    for (const p of this.had.values()) void p.then((d) => this.free(d), () => undefined);
    this.had.clear();
    this.data = null;
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
