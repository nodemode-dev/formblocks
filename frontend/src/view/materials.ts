import * as THREE from 'three';
import { glowPlain } from './glow';
import { surfaceGlsl, surfaceKey, type Surface } from './surface';
import { wideMaterial } from './wide-lines';

export const FACE_TINT = 'faceTint';
export const LINE_TINT = 'lineTint';
export const FADE = 'fbFade';

type Seen = 'whole' | 'fade' | 'outline';

const edgeInk = { value: new THREE.Vector4(0, 0, 0, 0) };

export function setEdgeInk(colour: string | null): void {
  if (!colour) { edgeInk.value.w = 0; return; }
  const c = new THREE.Color(colour);
  edgeInk.value.set(c.r, c.g, c.b, 1);
}

const edgeLight = { value: 1 };

export function setEdgeLight(level: number): void {
  edgeLight.value = level;
}

export function fadeGlsl(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute float ${FADE};\nvarying float vFbFade;`)
    .replace('#include <color_vertex>', `#include <color_vertex>\nvFbFade = ${FADE};`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vFbFade;')
    .replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= vFbFade;');
}

function tinted<M extends THREE.Material>(material: M, attribute: string, seen: Seen = 'whole'): M {
  const edge = attribute === LINE_TINT;
  const tint = seen === 'outline' ? 'diffuseColor = vFbTint;' : 'diffuseColor.rgb = mix(diffuseColor.rgb, vFbTint.rgb, vFbTint.a);';
  material.onBeforeCompile = (shader) => {
    if (edge) Object.assign(shader.uniforms, { fbEdge: edgeInk, fbLight: edgeLight });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 ${attribute};\nvarying vec4 vFbTint;`)
      .replace('#include <color_vertex>', `#include <color_vertex>\nvFbTint = ${attribute};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vFbTint;${edge ? '\nuniform vec4 fbEdge;\nuniform float fbLight;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${edge ? '\ndiffuseColor.rgb = mix(diffuseColor.rgb, fbEdge.rgb, fbEdge.a) * fbLight;' : ''}\n${tint}`);
    if (seen === 'fade') fadeGlsl(shader);
    if (!edge) glowPlain(shader);
  };
  material.customProgramCacheKey = () => `fb-${attribute}-${seen}`;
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

function fadeFace(side: THREE.Side, clear: boolean, ink: boolean): THREE.MeshPhongMaterial {
  const m = tinted(face(side, false), FACE_TINT, 'fade');
  m.transparent = true;
  m.depthWrite = !clear;
  m.colorWrite = ink;
  m.visible = ink || !clear;
  return m;
}

function fadeDepth(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float ${FADE};\nvarying float vFbFade;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFbFade = ${FADE};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFbFade;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= vFbFade) discard;');
  };
  m.customProgramCacheKey = () => 'fb-fade-depth';
  return m;
}

function line(seen: Seen = 'whole'): THREE.LineBasicMaterial {
  const m = new THREE.LineBasicMaterial({ vertexColors: true, transparent: seen !== 'whole', depthWrite: seen === 'whole' });
  m.defines = { USE_INSTANCING: '' };
  return tinted(m, LINE_TINT, seen);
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
#ifdef FB_FADE
attribute float ${FADE};
varying float vFbFade;
#endif
varying vec4 vFbTint;
varying float vKeep;
vec2 onScreen(mat4 m, vec3 p) {
  vec4 c = m * vec4(p, 1.0);
  return c.xy / c.w;
}
void main() {
  #include <color_vertex>
  vFbTint = ${LINE_TINT};
  #ifdef FB_FADE
  vFbFade = ${FADE};
  #endif
  mat4 m =projectionMatrix * (modelViewMatrix * instanceMatrix);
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
uniform float fbLight;
varying vec4 vFbTint;
varying float vKeep;
#ifdef FB_FADE
varying float vFbFade;
#endif
void main() {
  if (vKeep < 0.5) discard;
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

function optional(seen: Seen = 'whole'): THREE.ShaderMaterial {
  const defines: Record<string, string> = seen === 'fade' ? { FB_FADE: '' } : seen === 'outline' ? { FB_OUTLINE: '' } : {};
  return new THREE.ShaderMaterial({ vertexShader: optionalVertex, fragmentShader: optionalFragment, vertexColors: true, uniforms: { fbEdge: edgeInk, fbLight: edgeLight }, defines, transparent: seen !== 'whole', depthWrite: seen === 'whole' });
}

export interface FaceSet {
  solid: THREE.MeshPhongMaterial;
  solidTwo: THREE.MeshPhongMaterial;
  clear: THREE.MeshPhongMaterial;
  clearTwo: THREE.MeshPhongMaterial;
}

/** Every way a part's faces are drawn: solid, as a ghost, see-through while playing, and the depth that goes before that. */
export interface Skin { faces: FaceSet; ghostFaces: FaceSet; fadeFaces: FaceSet; maskFaces: FaceSet }

/** What a face material is, so a richer one can be made to match it. */
export interface FaceKind { clear: boolean; fading: boolean; surface: Surface | null }
export const kindOf = (m: THREE.Material): FaceKind | null => (m.userData.face as FaceKind | undefined) ?? null;

function fourOf(make: (side: THREE.Side, clear: boolean) => THREE.MeshPhongMaterial, fading: boolean, surface: Surface | null): FaceSet {
  const one = (side: THREE.Side, clear: boolean): THREE.MeshPhongMaterial => {
    const m = make(side, clear);
    m.userData.face = { clear: fading ? clear : m.transparent, fading, surface } satisfies FaceKind;
    return surface ? worn(m, surface) : m;
  };
  return { solid: one(THREE.FrontSide, false), solidTwo: one(THREE.DoubleSide, false), clear: one(THREE.FrontSide, true), clearTwo: one(THREE.DoubleSide, true) };
}

function worn(m: THREE.MeshPhongMaterial, surface: Surface): THREE.MeshPhongMaterial {
  const tint = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    tint.call(m, shader, renderer);
    surfaceGlsl(shader, surface, false);
  };
  m.customProgramCacheKey = () => `${key}-made`;
  return m;
}

function skin(surface: Surface | null): Skin {
  return {
    faces: fourOf((side, clear) => face(side, clear), false, surface),
    ghostFaces: fourOf((side, clear) => face(side, clear, clear ? 0.35 : 0.5), false, surface),
    fadeFaces: fourOf((side, clear) => fadeFace(side, clear, true), true, surface),
    maskFaces: fourOf((side, clear) => fadeFace(side, clear, false), true, null),
  };
}

export class Materials implements Skin {
  private readonly plain = skin(null);
  readonly faces = this.plain.faces;
  readonly ghostFaces = this.plain.ghostFaces;
  readonly fadeFaces = this.plain.fadeFaces;
  readonly maskFaces = this.plain.maskFaces;
  private readonly skins = new Map<string, Skin>();
  private shown = true;
  private through = 1;
  readonly fadeDepth = fadeDepth();
  readonly lines = line();
  readonly ghostLines = line();
  readonly fadeLines = line('fade');
  readonly outlineLines = line('outline');
  readonly optional = optional();
  readonly ghostOptional = optional();
  readonly fadeOptional = optional('fade');
  readonly outlineOptional = optional('outline');
  private readonly wides = new Map<THREE.Material, THREE.ShaderMaterial>();

  /** The material that draws the same lines as strips of any width, made when it is first asked for. */
  wideOf(thin: THREE.Material): THREE.ShaderMaterial {
    let wide = this.wides.get(thin);
    if (wide) return wide;
    const seen: Seen = thin === this.fadeLines || thin === this.fadeOptional ? 'fade' : thin === this.outlineLines || thin === this.outlineOptional ? 'outline' : 'whole';
    const optional = [this.optional, this.ghostOptional, this.fadeOptional, this.outlineOptional].some((m) => m === thin);
    wide = wideMaterial({ tint: LINE_TINT, fade: FADE }, { fbEdge: edgeInk, fbLight: edgeLight }, seen, optional);
    this.wides.set(thin, wide);
    return wide;
  }

  faceList(set: FaceSet): THREE.Material[] {
    return [set.solid, set.solidTwo, set.clear, set.clearTwo];
  }

  /** The faces of a part that is made of something, one skin for each way a material is laid. */
  skinOf(surface: Surface): Skin {
    const key = surfaceKey(surface.spec);
    let made = this.skins.get(key);
    if (made && kindOf(made.faces.solid)?.surface !== surface) {
      this.shed(made);
      made = undefined;
    }
    if (!made) {
      this.skins.set(key, (made = skin(surface)));
      this.lookOf(made, this.shown, this.through);
    }
    return made;
  }

  /** Lets go of the skins no part wears any more. */
  prune(used: Set<string>): void {
    for (const [key, made] of this.skins) if (!used.has(key)) { this.shed(made); this.skins.delete(key); }
  }

  private shed(made: Skin): void {
    for (const set of [made.faces, made.ghostFaces, made.fadeFaces, made.maskFaces]) for (const m of this.faceList(set)) m.dispose();
  }

  setLook(show: boolean, see: number): void {
    this.shown = show;
    this.through = see;
    for (const made of [this.plain, ...this.skins.values()]) this.lookOf(made, show, see);
  }

  private lookOf({ faces, fadeFaces, maskFaces }: Skin, show: boolean, see: number): void {
    for (const m of [faces.solid, faces.solidTwo]) {
      const clear = see < 1;
      if (m.transparent !== clear) m.needsUpdate = true;
      m.transparent = clear;
      m.opacity = see;
      m.depthWrite = !clear;
      m.visible = show;
    }
    for (const m of [faces.clear, faces.clearTwo, fadeFaces.clear, fadeFaces.clearTwo]) {
      m.opacity = Math.min(1, see);
      m.visible = show;
    }
    for (const m of [fadeFaces.solid, fadeFaces.solidTwo]) {
      m.opacity = see;
      m.depthWrite = see >= 1;
      m.visible = show;
    }
    for (const m of [maskFaces.solid, maskFaces.solidTwo]) m.visible = show && see >= 1;
  }

  dispose(): void {
    for (const made of [this.plain, ...this.skins.values()]) this.shed(made);
    this.skins.clear();
    for (const m of [this.lines, this.ghostLines, this.fadeLines, this.outlineLines, this.optional, this.ghostOptional, this.fadeOptional, this.outlineOptional, this.fadeDepth, ...this.wides.values()]) m.dispose();
  }
}
