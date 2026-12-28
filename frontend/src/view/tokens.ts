import * as THREE from 'three';

export interface SceneInk {
  background: THREE.Color;
  grid: THREE.Color;
  gridStrong: THREE.Color;
  select: THREE.Color;
  hover: THREE.Color;
  ghost: THREE.Color;
  blocked: THREE.Color;
  frozen: THREE.Color;
  axisX: THREE.Color;
  axisY: THREE.Color;
  axisZ: THREE.Color;
}

const WANTED: Array<[keyof SceneInk, string, string]> = [
  ['background', '--view-bg', '--bg-primary'],
  ['grid', '--view-grid', '--line-2'],
  ['gridStrong', '--view-grid-strong', '--text-muted'],
  ['select', '--view-select', '--accent-color'],
  ['hover', '--view-hover', '--accent-line'],
  ['ghost', '--view-ghost', '--text-secondary'],
  ['blocked', '--view-blocked', '--warn'],
  ['frozen', '--view-frozen', '--text-secondary'],
  ['axisX', '--view-axis-x', '--danger'],
  ['axisY', '--view-axis-y', '--ok'],
  ['axisZ', '--view-axis-z', '--accent-color'],
];

export const missingTokens = new Set<string>();

let sampler: CanvasRenderingContext2D | null = null;

function sample(css: string): THREE.Color {
  sampler ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const out = new THREE.Color();
  if (!sampler) return out;
  sampler.clearRect(0, 0, 1, 1);
  sampler.fillStyle = css;
  sampler.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = sampler.getImageData(0, 0, 1, 1).data;
  return out.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}

export function readInk(host: HTMLElement): SceneInk {
  const probe = document.createElement('span');
  probe.hidden = true;
  host.append(probe);
  const style = getComputedStyle(probe);
  const ink = {} as SceneInk;
  for (const [key, name, fallback] of WANTED) {
    const own = style.getPropertyValue(name).trim();
    if (!own) missingTokens.add(name);
    probe.style.color = `var(${own ? name : fallback})`;
    ink[key] = sample(getComputedStyle(probe).color);
  }
  probe.remove();
  return ink;
}
