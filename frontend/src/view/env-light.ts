import * as THREE from 'three';

export const ENV_GLSL = `
float fbPanel(vec3 d, vec3 axis, vec2 extent) {
  float k = dot(d, axis);
  if (k <= 0.0) return 0.0;
  vec3 t = normalize(cross(axis, abs(axis.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
  vec3 b = cross(axis, t);
  vec2 p = abs(vec2(dot(d, t), dot(d, b)) / k);
  vec2 q = 1.0 - smoothstep(extent * 0.75, extent, p);
  return q.x * q.y;
}
vec3 fbEnv(vec3 d) {
  float up = clamp(d.y, -1.0, 1.0);
  vec3 sky = mix(vec3(0.78, 0.80, 0.84), vec3(0.96, 0.98, 1.0), smoothstep(0.0, 0.9, up));
  vec3 low = mix(vec3(0.40, 0.39, 0.37), vec3(0.20, 0.20, 0.19), smoothstep(0.0, -0.6, up));
  vec3 c = mix(low, sky, smoothstep(-0.04, 0.04, up));
  c += vec3(3.2) * fbPanel(d, normalize(vec3(-0.35, 0.85, 0.40)), vec2(0.42, 0.26));
  c += vec3(1.5) * fbPanel(d, normalize(vec3(0.90, 0.30, -0.30)), vec2(0.12, 0.50));
  c += vec3(0.9) * fbPanel(d, normalize(vec3(-0.70, 0.20, -0.70)), vec2(0.30, 0.18));
  return c * 0.85;
}
`;

const vertex = `
varying vec3 vDir;
void main() {
  vDir = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

const fragment = `
varying vec3 vDir;
${ENV_GLSL}
void main() {
  gl_FragColor = vec4(fbEnv(normalize(vDir)), 1.0);
}
`;

const made = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();

export function studioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const had = made.get(renderer);
  if (had) return had;
  const scene = new THREE.Scene();
  const geometry = new THREE.SphereGeometry(10, 48, 24);
  const material = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, side: THREE.BackSide, depthWrite: false });
  scene.add(new THREE.Mesh(geometry, material));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(scene, 0.02, 0.1, 100).texture;
  pmrem.dispose();
  geometry.dispose();
  material.dispose();
  made.set(renderer, texture);
  return texture;
}

export const ENV_PER_SKY = 0.6 / 1.7;
export const SUN_PER_KEY = 1.2;

const offset = new THREE.Vector3();

export function sunFrom(camera: THREE.Camera, out: THREE.Vector3): THREE.Vector3 {
  offset.set(-0.35, 0.8, 0.45).applyQuaternion(camera.quaternion);
  offset.y = Math.abs(offset.y) + 0.4;
  return out.copy(offset).normalize();
}

export const NEUTRAL_GLSL = `
vec3 fbNeutral(vec3 c) {
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) return c;
  float d = 0.24;
  float next = 1.0 - d * d / (peak + d - 0.76);
  c *= next / peak;
  float g = 1.0 - 1.0 / (0.15 * (peak - next) + 1.0);
  return mix(c, vec3(next), g);
}
vec3 fbToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
`;
