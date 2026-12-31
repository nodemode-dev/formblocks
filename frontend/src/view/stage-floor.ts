import * as THREE from 'three';
import { FloorMirror, MIRROR, mirrorGlsl } from './floor-mirror';
import type { SceneSettings } from './scene-types';
import { MADE, surfaceGlsl, type Surface } from './surface';

/** How many times the model's radius the floor reaches, and from where on it fades into what is behind it. */
export const STAGE_FAR = 14;
export const STAGE_NEAR = 5;
const BELOW = 0.25;

const LOOK = {
  fbFirst: { value: new THREE.Color() },
  fbSecond: { value: new THREE.Color() },
  /** The middle of the floor, and where it begins to fade and is gone. */
  fbSpan: { value: new THREE.Vector4() },
  fbSquare: { value: 160 },
  fbChecked: { value: 0 },
};

const FADE_GLSL = `
uniform vec3 fbFirst;
uniform vec3 fbSecond;
uniform vec4 fbSpan;
uniform float fbSquare;
uniform float fbChecked;
varying vec2 vFbFloor;
float fbChecker(vec2 p) {
  vec2 w = max(fwidth(p), vec2(1e-4));
  vec2 i = 2.0 * (abs(fract((p - 0.5 * w) * 0.5) - 0.5) - abs(fract((p + 0.5 * w) * 0.5) - 0.5)) / w;
  return 0.5 - 0.5 * i.x * i.y;
}`;

interface Shader { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }

function floorGlsl(shader: Shader, worn: boolean, real: boolean): void {
  Object.assign(shader.uniforms, LOOK, MIRROR);
  const mirror = mirrorGlsl(worn ? 'clamp(fbPack.g, 0.04, 1.0)' : 'fbMirrorRough');
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vFbFloor;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFbFloor = position.xz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FADE_GLSL}${mirror.head}\nvec3 fbOwn;\nfloat fbShine;`)
    .replace('#include <color_fragment>', `diffuseColor.rgb = mix(fbFirst, fbSecond, fbChecked * fbChecker(vFbFloor / fbSquare));
fbOwn = diffuseColor.rgb;
fbShine = 0.0;
#include <color_fragment>`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
material.specularColor = vec3(fbPolish(roughnessFactor));
material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);`)
    .replace('#include <opaque_fragment>', `${mirror.read}
outgoingLight = outgoingLight${real ? ' - reflectedLight.indirectSpecular * fbSeen.a' : ' * (1.0 - fbShareOf * fbSeen.a)'} + fbSeen.rgb * fbShareOf;
diffuseColor.a = 1.0 - smoothstep(fbSpan.z, fbSpan.w, distance(vFbFloor, fbSpan.xy));
#include <opaque_fragment>`);
}

function blended<M extends THREE.Material>(m: M, surface: Surface | null, real: boolean): M {
  Object.assign(m, {
    premultipliedAlpha: true, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  m.onBeforeCompile = (shader) => {
    floorGlsl(shader, surface !== null, real);
    if (surface) {
      surfaceGlsl(shader, surface, real);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n#define vColor vec4(fbOwn, 1.0)');
    }
  };
  m.customProgramCacheKey = () => `fb-stage-${real}-${surface !== null}`;
  return m;
}

/** What the model stands on when the scene has a floor of its own. Its pattern lies on the world, so it never slides under a growing model. */
export class StageFloor {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhongMaterial | THREE.MeshPhysicalMaterial>;
  private readonly corners = new Float32Array(12);
  private surface: Surface | null = null;
  private plain = this.phong(null);
  private rich: THREE.MeshPhysicalMaterial | null = null;
  private gloss = 0.3;
  private readonly mirror = new FloorMirror();

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.corners, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    geometry.setAttribute(MADE, new THREE.BufferAttribute(new Float32Array([1, 1, 1, 1]), 1));
    geometry.setIndex([0, 2, 1, 0, 3, 2]);
    this.mesh = new THREE.Mesh(geometry, this.plain);
    this.mesh.name = 'stage-floor';
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = -900;
    this.mesh.visible = false;
  }

  private phong(surface: Surface | null): THREE.MeshPhongMaterial {
    return blended(new THREE.MeshPhongMaterial(), surface, false);
  }

  /** Takes the scene's word on the floor; the surface is the material it is made of, if it is one. */
  set(s: SceneSettings, surface: Surface | null): void {
    LOOK.fbFirst.value.set(s.floor_colour);
    LOOK.fbSecond.value.set(s.floor_second);
    LOOK.fbSquare.value = s.floor_size;
    LOOK.fbChecked.value = s.floor === 'checker' ? 1 : 0;
    this.gloss = s.floor_gloss / 100;
    if (s.floor === 'none') this.mirror.release();
    if (surface !== this.surface) {
      this.surface = surface;
      this.plain.dispose();
      this.rich?.dispose();
      this.rich = null;
      this.plain = this.phong(surface);
      this.mesh.material = this.plain;
    }
    this.plain.shininess = 8 + 180 * this.gloss * this.gloss;
    this.plain.specular.setScalar(0.02 + 0.3 * this.gloss);
    if (this.rich) this.rich.roughness = roughOf(this.gloss);
  }

  place(sphere: THREE.Sphere, y: number): void {
    const r = Math.max(sphere.radius, 60) * STAGE_FAR;
    const { x, z } = sphere.center;
    const at = [x - r, y - BELOW, z - r, x + r, y - BELOW, z - r, x + r, y - BELOW, z + r, x - r, y - BELOW, z + r];
    LOOK.fbSpan.value.set(x, z, (r * STAGE_NEAR) / STAGE_FAR, r);
    this.mesh.visible = true;
    if (at.every((v, i) => Math.fround(v) === this.corners[i])) return;
    this.corners.set(at);
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
  }

  /** Has the mirrored picture ready for the frame that is drawn next, when the floor is shiny enough to show one. */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, shown: ReadonlySet<THREE.Object3D>, hidden: readonly THREE.Object3D[], rect: { x: number; y: number; w: number; h: number }): () => void {
    const rough = this.surface ? this.surface.material.rough : roughOf(this.gloss);
    return this.mirror.draw(renderer, scene, camera, this.corners[1] ?? 0, rough, shown, hidden, rect);
  }

  /** The realistic view draws it with a material that takes reflections of the surroundings; answers what puts the plain one back. */
  enrich(): () => void {
    this.rich ??= blended(new THREE.MeshPhysicalMaterial({ roughness: roughOf(this.gloss), metalness: 0 }), this.surface, true);
    this.mesh.material = this.rich;
    return () => { this.mesh.material = this.plain; };
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.plain.dispose();
    this.rich?.dispose();
    this.mirror.release();
  }
}

/** From chalk to a mirror: a floor at nothing is matt, and at a hundred percent it is as smooth as glass. */
export const roughOf = (gloss: number): number => Math.max(0.03, 0.92 * (1 - gloss) ** 1.2);
