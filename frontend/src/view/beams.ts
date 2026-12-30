import * as THREE from 'three';
import { lampOf } from './scene-lights';
import type { SceneLight } from './scene-types';

const SIDES = 48;
const PAST_TARGET = 1.8;
const STRENGTH = 1.6;
const DOWN = new THREE.Vector3(0, -1, 0);

/** Where a ray runs through a spot's cone, and how brightly the air shines at a place in it. The view and Render Image share it. */
export const BEAM_GLSL = `
bool beamSpan(vec3 o, vec3 d, vec3 apex, vec3 axis, float edge, float len, out float from, out float to) {
  vec3 w = o - apex;
  float da = dot(d, axis);
  float wa = dot(w, axis);
  float k = edge * edge;
  float a = da * da - k;
  float b = da * wa - dot(d, w) * k;
  float c = wa * wa - dot(w, w) * k;
  from = -1e30;
  to = 1e30;
  if (abs(da) > 1e-6) {
    float t0 = -wa / da;
    float t1 = (len - wa) / da;
    from = min(t0, t1);
    to = max(t0, t1);
  } else if (wa < 0.0 || wa > len) return false;
  float disc = b * b - a * c;
  if (abs(a) < 1e-7) return to > from;
  if (disc < 0.0) return a > 0.0 && to > from;
  float root = sqrt(disc);
  float r0 = (-b - root) / a;
  float r1 = (-b + root) / a;
  float low = min(r0, r1);
  float high = max(r0, r1);
  if (a < 0.0) { from = max(from, low); to = min(to, high); }
  else if (da > 0.0) from = max(from, high);
  else to = min(to, low);
  return to > from;
}
float beamAt(vec3 p, vec3 apex, vec3 axis, float edge, float core, float len) {
  vec3 w = p - apex;
  float h = dot(w, axis);
  if (h <= 0.0 || h >= len) return 0.0;
  float x = h / len;
  float round = smoothstep(edge, core, h / max(length(w), 1e-4));
  return round * pow(1.0 - x, 1.3) * 0.22 / (0.22 + x);
}
`;

const vertex = `
varying vec3 vWorld;
varying float vFlat;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vFlat = projectionMatrix[2][3] == -1.0 ? 0.0 : 1.0;
  gl_Position = projectionMatrix * viewMatrix * world;
  gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);
}
`;

const fragment = `
uniform vec3 uApex;
uniform vec3 uAxis;
uniform vec3 uColour;
uniform vec4 uCone;
uniform float uGround;
varying vec3 vWorld;
varying float vFlat;
${BEAM_GLSL}
void main() {
  vec3 look = -normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
  vec3 d = vFlat > 0.5 ? look : normalize(vWorld - cameraPosition);
  vec3 o = vFlat > 0.5 ? vWorld - look * uCone.z * 4.0 : cameraPosition;
  float from;
  float to;
  if (!beamSpan(o, d, uApex, uAxis, uCone.x, uCone.z, from, to)) discard;
  from = max(from, 0.0);
  if (uApex.y > uGround && d.y < -1e-5 && o.y > uGround) to = min(to, (uGround - o.y) / d.y);
  if (to <= from) discard;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float step = (to - from) / 20.0;
  float sum = 0.0;
  for (int i = 0; i < 20; i++) sum += beamAt(o + d * (from + step * (float(i) + jitter)), uApex, uAxis, uCone.x, uCone.y, uCone.z);
  float seen = 1.0 - exp(-sum * step / uCone.z * uCone.w);
  if (seen < 0.002) discard;
  gl_FragColor = vec4(uColour * seen, seen);
  #include <colorspace_fragment>
}
`;

export interface BeamShape { apex: THREE.Vector3; axis: THREE.Vector3; edge: number; core: number; length: number; strength: number; colour: THREE.Color; half: number }

/** The beam of a spot as the view and Render Image draw it, or null when its air does not shine. */
export function beamOf(l: SceneLight, exposure: number): BeamShape | null {
  if (l.kind !== 'spot' || !(l.beam > 0)) return null;
  const apex = new THREE.Vector3().fromArray(l.scene.position);
  const axis = new THREE.Vector3().fromArray(l.scene.target).sub(apex);
  const away = Math.max(axis.length(), 1);
  axis.divideScalar(away);
  const { half, colour } = lampOf(l);
  const core = Math.cos(half * (1 - Math.max(0.12, Math.min(1, l.softness))));
  return { apex, axis, half, edge: Math.cos(half), core, length: l.range > 0 ? l.range : away * PAST_TARGET, strength: (l.beam * STRENGTH * exposure * Math.max(l.power, 5)) / 50, colour };
}

export class Beams {
  readonly group = new THREE.Group();
  private readonly meshes = new Map<string, THREE.Mesh<THREE.ConeGeometry, THREE.ShaderMaterial>>();
  private readonly way = new THREE.Vector3();
  private readonly ground = { value: -1e9 };

  constructor() {
    this.group.name = 'light-beams';
  }

  set(lights: SceneLight[], exposure: number): void {
    const wanted = new Map(lights.flatMap((l) => { const b = beamOf(l, exposure); return b ? [[l.name, b] as const] : []; }));
    for (const [name, mesh] of this.meshes) if (!wanted.has(name)) { this.drop(mesh); this.meshes.delete(name); }
    for (const [name, beam] of wanted) this.place(this.meshes.get(name) ?? this.make(name), beam);
  }

  /** The height the floor is drawn at, where the beams end. */
  stand(height: number): void {
    this.ground.value = Math.max(height, -1e9);
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) this.drop(mesh);
    this.meshes.clear();
    this.group.removeFromParent();
  }

  private make(name: string): THREE.Mesh<THREE.ConeGeometry, THREE.ShaderMaterial> {
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uApex: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3() }, uColour: { value: new THREE.Color() }, uCone: { value: new THREE.Vector4() }, uGround: this.ground },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(1 / Math.cos(Math.PI / SIDES), 1, SIDES).translate(0, -0.5, 0), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 40;
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      const inside = this.holds(material.uniforms, camera);
      material.side = inside ? THREE.BackSide : THREE.FrontSide;
      material.depthTest = !inside;
    };
    this.meshes.set(name, mesh);
    this.group.add(mesh);
    return mesh;
  }

  /** Whether the eye is in the cone, where its near side cannot be drawn. */
  private holds(u: Record<string, THREE.IUniform>, camera: THREE.Camera): boolean {
    if (camera.projectionMatrix.elements[11] !== -1) return false;
    const apex = u['uApex']!.value as THREE.Vector3;
    const cone = u['uCone']!.value as THREE.Vector4;
    this.way.setFromMatrixPosition(camera.matrixWorld).sub(apex);
    const along = this.way.dot(u['uAxis']!.value as THREE.Vector3);
    const near = cone.z * 0.03;
    return along > -near && along < cone.z + near && along + near > this.way.length() * cone.x;
  }

  private place(mesh: THREE.Mesh<THREE.ConeGeometry, THREE.ShaderMaterial>, b: BeamShape): void {
    const u = mesh.material.uniforms;
    (u['uApex']!.value as THREE.Vector3).copy(b.apex);
    (u['uAxis']!.value as THREE.Vector3).copy(b.axis);
    (u['uColour']!.value as THREE.Color).copy(b.colour);
    (u['uCone']!.value as THREE.Vector4).set(b.edge, b.core, b.length, b.strength * 6);
    const wide = Math.tan(Math.min(b.half, 1.5)) * b.length;
    mesh.position.copy(b.apex);
    mesh.quaternion.setFromUnitVectors(DOWN, b.axis);
    mesh.scale.set(wide, b.length, wide);
    mesh.updateMatrixWorld(true);
  }

  private drop(mesh: THREE.Mesh<THREE.ConeGeometry, THREE.ShaderMaterial>): void {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}
