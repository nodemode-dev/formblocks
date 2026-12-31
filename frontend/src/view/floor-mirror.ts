import * as THREE from 'three';
import { coarse } from './touch-hub';

/** From this rough on a floor shows nothing of what stands on it. */
const BLIND = 0.56;
const CLEAR = 0.2;
const SHARE = 0.5;
const SHARE_TOUCH = 0.34;

/** What the floor's shader reads: the mirrored picture, where on the screen it lies, and whether there is one. */
export const MIRROR = {
  fbMirror: { value: null as THREE.Texture | null },
  /** Left, bottom, and one over the width and the height, in pixels of what is drawn into. */
  fbMirrorAt: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** The part of the texture that is used, and 1 when the picture is of this drawing. */
  fbMirrorPart: { value: new THREE.Vector3(1, 1, 0) },
  fbMirrorRough: { value: 0.5 },
};

export const mirrors = (rough: number): boolean => rough < BLIND;

/** How much a floor gives back when it is looked at from straight above. A shiny one is polished, so it mirrors from every side; a matt one is plain plastic. */
export const POLISH_GLSL = 'float fbPolish(float rough) { return mix(0.34, 0.04, smoothstep(0.03, 0.5, rough)); }';

/** `rough` is an expression for how rough the floor is where it is drawn. The mirrored picture has the model alone, its alpha says where; around it the floor stays as it was. */
export const mirrorGlsl = (rough: string): { head: string; read: string } => ({
  head: `
uniform sampler2D fbMirror;
uniform vec4 fbMirrorAt;
uniform vec3 fbMirrorPart;
uniform float fbMirrorRough;
${POLISH_GLSL}
vec4 fbMirrored(float rough) {
  float seen = fbMirrorPart.z * (1.0 - smoothstep(${CLEAR.toFixed(2)}, ${BLIND.toFixed(2)}, rough));
  if (seen <= 0.0) return vec4(0.0);
  vec2 at = (gl_FragCoord.xy - fbMirrorAt.xy) * fbMirrorAt.zw;
  at = vec2(1.0 - at.x, at.y) * fbMirrorPart.xy;
  float blur = rough * rough * 42.0;
  vec2 step = blur * 0.5 / vec2(textureSize(fbMirror, 0));
  float lod = log2(1.0 + blur);
  vec4 c = textureLod(fbMirror, at, lod) * 0.36;
  c += (textureLod(fbMirror, at + step, lod) + textureLod(fbMirror, at - step, lod)
    + textureLod(fbMirror, at + vec2(step.x, -step.y), lod) + textureLod(fbMirror, at + vec2(-step.x, step.y), lod)) * 0.16;
  return c * seen;
}`,
  read: `vec4 fbSeen = fbMirrored(${rough});
float fbShareOf = mix(fbPolish(${rough}), 1.0, pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 5.0));`,
});

/** Draws the model once more as it is seen from below the floor, before the frame itself, so a shiny floor can show it. */
export class FloorMirror {
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly eyes = { perspective: new THREE.PerspectiveCamera(), orthographic: new THREE.OrthographicCamera() };
  private readonly turn = new THREE.Matrix4();
  private readonly flip = new THREE.Matrix4().makeScale(-1, 1, 1);
  private readonly colour = new THREE.Color();
  private readonly at = new THREE.Vector3();

  /** The camera under the floor. Its picture is turned left to right, so that faces keep the side they are drawn from. */
  private eye(camera: THREE.Camera, y: number): THREE.Camera {
    const flat = camera.projectionMatrix.elements[15] === 1;
    const eye = flat ? this.eyes.orthographic : this.eyes.perspective;
    eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
    this.turn.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1);
    eye.matrixWorld.copy(camera.matrixWorld).premultiply(this.turn).multiply(this.flip);
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    eye.matrixWorld.decompose(eye.position, eye.quaternion, eye.scale);
    eye.projectionMatrix.copy(camera.projectionMatrix).premultiply(this.flip).multiply(this.flip);
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    eye.layers.mask = camera.layers.mask;
    return eye;
  }

  /** `shown` are the only children of the scene the mirror has; `rect` is where the frame will be drawn, in pixels. Answers what clears it away. */
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, y: number, rough: number, shown: ReadonlySet<THREE.Object3D>, hidden: readonly THREE.Object3D[], rect: { x: number; y: number; w: number; h: number }): () => void {
    MIRROR.fbMirrorPart.value.z = 0;
    MIRROR.fbMirrorRough.value = rough;
    if (camera.parent === null && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    this.at.setFromMatrixPosition(camera.matrixWorld);
    if (!mirrors(rough) || this.at.y <= y) return () => undefined;
    const share = coarse() ? SHARE_TOUCH : SHARE;
    const w = Math.max(1, Math.round(rect.w * share));
    const h = Math.max(1, Math.round(rect.h * share));
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    } else if (this.target.width < w || this.target.height < h) this.target.setSize(Math.max(w, this.target.width), Math.max(h, this.target.height));
    const target = this.target;
    const was = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), background: scene.background, clear: renderer.autoClear };
    renderer.getClearColor(this.colour);
    const off = [...scene.children.filter((o) => o.visible && !shown.has(o)), ...hidden.filter((o) => o.visible)];
    for (const o of off) o.visible = false;
    target.viewport.set(0, 0, w, h);
    target.scissor.set(0, 0, w, h);
    target.scissorTest = true;
    scene.background = null;
    try {
      renderer.setClearColor(0x000000, 0);
      renderer.autoClear = true;
      renderer.setRenderTarget(target);
      renderer.render(scene, this.eye(camera, y));
    } finally {
      for (const o of off) o.visible = true;
      scene.background = was.background;
      renderer.autoClear = was.clear;
      renderer.setClearColor(this.colour, was.alpha);
      renderer.setRenderTarget(was.target);
    }
    MIRROR.fbMirror.value = target.texture;
    MIRROR.fbMirrorAt.value.set(rect.x, rect.y, 1 / rect.w, 1 / rect.h);
    MIRROR.fbMirrorPart.value.set(w / target.width, h / target.height, 1);
    return () => { MIRROR.fbMirrorPart.value.z = 0; };
  }

  /** Lets go of the picture when no floor mirrors any more. */
  release(): void {
    this.target?.dispose();
    this.target = null;
    MIRROR.fbMirror.value = null;
    MIRROR.fbMirrorPart.value.z = 0;
  }
}
