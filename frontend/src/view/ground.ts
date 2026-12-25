import * as THREE from 'three';
import type { SceneInk } from './tokens';

const STUD = 20;
const TEN_STUDS = 200;

const vertex = `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const fragment = `
uniform vec3 minorInk;
uniform vec3 majorInk;
uniform vec3 axisXInk;
uniform vec3 axisZInk;
uniform vec3 centre;
uniform float reach;
uniform float strength;
uniform float showGrid;
uniform float showAxes;
uniform float majorStep;
uniform float gridAlpha;
uniform vec3 fillInk;
uniform float fillAlpha;
varying vec3 vWorld;
float lineAt(float step, out float density) {
  vec2 c = vWorld.xz / step;
  vec2 w = fwidth(c);
  density = max(w.x, w.y);
  vec2 g = abs(fract(c - 0.5) - 0.5) / max(w, vec2(1e-6));
  return 1.0 - min(min(g.x, g.y), 1.0);
}
void main() {
  float dMinor;
  float dMajor;
  float minor = lineAt(${STUD.toFixed(1)}, dMinor) * (1.0 - smoothstep(0.15, 0.45, dMinor));
  float major = lineAt(majorStep, dMajor) * (1.0 - smoothstep(0.3, 0.8, dMajor));
  float fade = 1.0 - smoothstep(reach * 0.35, reach, distance(vWorld.xz, centre.xz));
  vec2 axisW = max(fwidth(vWorld.xz) * 1.5, vec2(1e-6));
  float onX = 1.0 - min(abs(vWorld.z) / axisW.y, 1.0);
  float onZ = 1.0 - min(abs(vWorld.x) / axisW.x, 1.0);
  float axis = max(onX, onZ) * showAxes;
  minor *= showGrid * gridAlpha;
  major *= showGrid * gridAlpha;
  float alpha = max(max(minor * 0.7, major), axis) * fade * strength;
  float under = fillAlpha * fade * strength;
  float total = alpha + under * (1.0 - alpha);
  if (total < 0.004) discard;
  vec3 ink = mix(minorInk, majorInk, major);
  ink = mix(ink, onX >= onZ ? axisXInk : axisZInk, axis);
  gl_FragColor = vec4((ink * alpha + fillInk * under * (1.0 - alpha)) / total, total);
  #include <colorspace_fragment>
}
`;

export class Ground {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly uniforms = {
    minorInk: { value: new THREE.Color() },
    majorInk: { value: new THREE.Color() },
    axisXInk: { value: new THREE.Color() },
    axisZInk: { value: new THREE.Color() },
    centre: { value: new THREE.Vector3() },
    reach: { value: 2000 },
    strength: { value: 1 },
    showGrid: { value: 1 },
    showAxes: { value: 1 },
    majorStep: { value: TEN_STUDS },
    gridAlpha: { value: 1 },
    fillInk: { value: new THREE.Color() },
    fillAlpha: { value: 0 },
  };
  private ink: SceneInk | null = null;
  private gridColour: string | null = null;

  show(grid: boolean, axes: boolean): void {
    this.uniforms.showGrid.value = grid ? 1 : 0;
    this.uniforms.showAxes.value = axes ? 1 : 0;
    this.mesh.visible = grid || axes || this.uniforms.fillAlpha.value > 0;
  }

  setLook(look: { colour: string | null; strength: number; majorStuds: number; fill: string | null }): void {
    this.gridColour = look.colour;
    this.uniforms.gridAlpha.value = look.strength;
    this.uniforms.majorStep.value = look.majorStuds * STUD;
    this.uniforms.fillAlpha.value = look.fill ? 1 : 0;
    if (look.fill) this.uniforms.fillInk.value.set(look.fill);
    if (this.ink) this.setInk(this.ink, this.mesh.material.blendSrcAlpha !== null);
    this.mesh.visible = this.uniforms.showGrid.value > 0 || this.uniforms.showAxes.value > 0 || this.uniforms.fillAlpha.value > 0;
  }

  constructor(ink: SceneInk) {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'ground';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.setInk(ink);
  }

  /** `whole` keeps the picture opaque under the lines, so the page behind the view does not shine through them. */
  setInk(ink: SceneInk, whole = false): void {
    this.ink = ink;
    this.mesh.material.blendSrcAlpha = whole ? THREE.OneFactor : null;
    this.mesh.material.blendDstAlpha = whole ? THREE.OneMinusSrcAlphaFactor : null;
    if (this.gridColour) {
      this.uniforms.majorInk.value.set(this.gridColour);
      this.uniforms.minorInk.value.set(this.gridColour).lerp(ink.background, 0.35);
    } else {
      this.uniforms.minorInk.value.copy(ink.grid);
      this.uniforms.majorInk.value.copy(ink.gridStrong);
    }
    this.uniforms.axisXInk.value.copy(ink.axisX);
    this.uniforms.axisZInk.value.copy(ink.axisZ);
  }

  follow(target: THREE.Vector3, camera: THREE.PerspectiveCamera, modelRadius: number): void {
    const height = Math.abs(camera.position.y);
    const reach = Math.max(modelRadius * 3, camera.position.distanceTo(target) * 3, height * 4, TEN_STUDS * 4);
    const x = Math.round(target.x / TEN_STUDS) * TEN_STUDS;
    const z = Math.round(target.z / TEN_STUDS) * TEN_STUDS;
    this.mesh.position.set(x, 0, z);
    this.mesh.scale.set(reach, 1, reach);
    this.mesh.updateMatrixWorld(true);
    this.uniforms.centre.value.set(target.x, 0, target.z);
    this.uniforms.reach.value = reach;
    this.uniforms.strength.value = camera.position.y < 0 ? 0.3 : 1;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
