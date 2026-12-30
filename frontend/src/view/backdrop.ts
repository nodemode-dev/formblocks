import * as THREE from 'three';
import type { SceneLight, SceneSettings } from './scene-types';

export type BackdropKind = Exclude<SceneSettings['background'], 'display'>;

export interface Backdrop { texture: THREE.CanvasTexture; floor: THREE.Color; dark: boolean }

const HEIGHT = 512;
const PLAIN: Record<Exclude<BackdropKind, 'sky' | 'environment'>, Array<[number, string]>> = {
  white: [[0, '#ffffff'], [1, '#ffffff']],
  studio: [[0, '#dfe3e8'], [0.55, '#f1f3f5'], [1, '#c9ced5']],
  dark: [[0, '#0b0c10'], [0.5, '#15171d'], [1, '#090a0d']],
};
const DAY = { top: new THREE.Color('#5f9fe0'), middle: new THREE.Color('#a9cdf0'), low: new THREE.Color('#e4eff8'), ground: new THREE.Color('#c3cfd8') };
const DUSK = { top: new THREE.Color('#33436f'), middle: new THREE.Color('#8f6f8e'), low: new THREE.Color('#ffb98a'), ground: new THREE.Color('#5c4a57') };

function duskOf(lights: SceneLight[]): number {
  const sun = lights.find((l) => l.kind === 'sun' && l.enabled);
  if (!sun) return 0;
  const { position: p, target: t } = sun.scene;
  const d = [0, 1, 2].map((i) => (p[i] ?? 0) - (t[i] ?? 0));
  const height = (d[1] ?? 0) / Math.max(Math.hypot(d[0] ?? 0, d[1] ?? 0, d[2] ?? 0), 1e-6);
  const c = new THREE.Color(sun.colour);
  const warm = THREE.MathUtils.clamp((c.r - c.b) * 1.6, 0, 1);
  return warm * (1 - THREE.MathUtils.smoothstep(height, 0.35, 0.75));
}

/** The three colours an environment is known by, for the places where its picture is not drawn. */
export interface Horizon { zenith: THREE.Color; horizon: THREE.Color; ground: THREE.Color }

function stopsOf(kind: BackdropKind, lights: SceneLight[], around: Horizon | null): Array<[number, string]> {
  if (kind === 'environment') return around ? [[0, `#${around.zenith.getHexString()}`], [0.5, `#${around.horizon.getHexString()}`], [1, `#${around.ground.getHexString()}`]] : PLAIN.studio;
  if (kind !== 'sky') return PLAIN[kind];
  const dusk = Math.round(duskOf(lights) * 20) / 20;
  const mixed = (part: keyof typeof DAY): string => `#${DAY[part].clone().lerp(DUSK[part], dusk).getHexString()}`;
  return [[0, mixed('top')], [0.38, mixed('middle')], [0.6, mixed('low')], [0.78, mixed('ground')], [1, mixed('ground')]];
}

/** The backgrounds a model may choose, kept as one texture that is painted again only when its colours change. */
export class Backdrops {
  private made: Backdrop | null = null;
  private key = '';

  of(kind: BackdropKind, lights: SceneLight[], around: Horizon | null = null): Backdrop {
    const stops = stopsOf(kind, lights, around);
    const key = JSON.stringify(stops);
    if (this.made && key === this.key) return this.made;
    this.made?.texture.dispose();
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = HEIGHT;
    const g = canvas.getContext('2d');
    if (g) {
      const fill = g.createLinearGradient(0, 0, 0, HEIGHT);
      for (const [at, colour] of stops) fill.addColorStop(at, colour);
      g.fillStyle = fill;
      g.fillRect(0, 0, 2, HEIGHT);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.name = `backdrop-${kind}`;
    this.made = { texture, floor: new THREE.Color(stops[stops.length - 1]?.[1] ?? '#000000'), dark: kind === 'dark' };
    this.key = key;
    return this.made;
  }

  dispose(): void {
    this.made?.texture.dispose();
    this.made = null;
    this.key = '';
  }
}

/** Grid colours that stay quiet over a background, whatever the theme's own are. */
export function gridOver(floor: THREE.Color): { background: THREE.Color; grid: THREE.Color; gridStrong: THREE.Color } {
  const light = floor.r + floor.g + floor.b > 0.9;
  const to = new THREE.Color(light ? 0x000000 : 0xffffff);
  const at = (k: number): THREE.Color => floor.clone().lerp(to, k);
  return { background: floor.clone(), grid: at(light ? 0.18 : 0.03), gridStrong: at(light ? 0.4 : 0.09) };
}

/** Shows only the part of a background that one tile of a larger picture holds; no tile shows all of it. */
export function tileBackdrop(background: unknown, tile: { width: number; height: number; x: number; y: number; w: number; h: number } | null): void {
  if (!(background instanceof THREE.Texture)) return;
  background.offset.set(tile ? tile.x / tile.width : 0, tile ? 1 - (tile.y + tile.h) / tile.height : 0);
  background.repeat.set(tile ? tile.w / tile.width : 1, tile ? tile.h / tile.height : 1);
}
