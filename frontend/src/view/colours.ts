import * as THREE from 'three';
import type { ViewColour } from './doc-types';

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const MAIN = 16;
const EDGE = 24;
const DIRECT = 0x2000000;
export const FINISH_CODES: Record<string, number> = { CHROME: 1, METAL: 2, MATTE_METALLIC: 3, PEARLESCENT: 4, RUBBER: 5 };

function rgba(hex: string, alpha = 1): Rgba {
  const c = new THREE.Color();
  try {
    c.setStyle(hex.trim(), THREE.SRGBColorSpace);
  } catch {
    c.setRGB(0.5, 0.5, 0.5, THREE.SRGBColorSpace);
  }
  return { r: c.r, g: c.g, b: c.b, a: alpha };
}

function direct(code: number): Rgba | null {
  if (code < DIRECT || code > 0x2ffffff) return null;
  const c = new THREE.Color().setHex(code & 0xffffff, THREE.SRGBColorSpace);
  return { r: c.r, g: c.g, b: c.b, a: 1 };
}

export class ColourTable {
  private readonly face = new Map<number, Rgba>();
  private readonly edge = new Map<number, Rgba>();
  private readonly finishes = new Map<number, number>();
  private readonly glows = new Map<number, number>();
  private fallback: Rgba = rgba('#ffff80');
  private fallbackEdge: Rgba = rgba('#7f7f7f');

  load(rows: ViewColour[]): void {
    this.face.clear();
    this.edge.clear();
    this.glows.clear();
    for (const row of rows) {
      this.face.set(row.code, rgba(row.value, Math.max(0, Math.min(255, row.alpha)) / 255));
      this.edge.set(row.code, rgba(row.edge));
      const finish = FINISH_CODES[(row.finish ?? '').toUpperCase()];
      if (finish) this.finishes.set(row.code, finish);
      if (row.luminance) this.glows.set(row.code, Math.sqrt(Math.min(255, row.luminance) / 255));
    }
    this.fallback = this.face.get(MAIN) ?? this.fallback;
    this.fallbackEdge = this.face.get(EDGE) ?? this.fallbackEdge;
  }

  get ready(): boolean {
    return this.face.size > 0;
  }

  faceOf(code: number, placement: number): Rgba {
    if (code === MAIN) return this.solid(placement);
    if (code === EDGE) return this.edgeOf(placement);
    return this.solid(code);
  }

  lineOf(code: number, placement: number): Rgba {
    if (code === EDGE) return this.edgeOf(placement);
    if (code === MAIN) return this.solid(placement);
    return this.solid(code);
  }

  solid(code: number): Rgba {
    return this.face.get(code) ?? direct(code) ?? this.fallback;
  }

  edgeOf(code: number): Rgba {
    return this.edge.get(code) ?? this.fallbackEdge;
  }

  finishOf(code: number, placement: number): number {
    return this.finishes.get(code === MAIN || code === EDGE ? placement : code) ?? 0;
  }

  /** How bright a colour glows by itself, 0 to 1, from its LUMINANCE. */
  glowOf(code: number, placement: number): number {
    return this.glows.get(code === MAIN || code === EDGE ? placement : code) ?? 0;
  }

  clear(code: number): boolean {
    return this.solid(code).a < 1;
  }
}
