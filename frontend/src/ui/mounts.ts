import type { Colour, DocChanges, ModelDoc, Ray } from '../io/api';
import type { ViewDisplay } from '../view/doc-types';
import type { EnvSource } from '../view/environment';
import type { SurfaceSource } from '../view/surface';
import type { CarryZone } from './carry';

export type PointerPhase = 'move' | 'commit' | 'cancel';
export type ViewName = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export interface Ghost { part: string; colour: number; position: number[]; rotation: number[]; blocked: boolean; snapped: boolean; marks?: number[][] }

export interface ViewportDeps {
  fetchMesh(part: string): Promise<ArrayBuffer>;
  surfaces: SurfaceSource;
  environment(id: string): Promise<EnvSource>;
  colours(): Promise<Colour[]>;
  onPick(ids: string[], mode: 'set' | 'add' | 'toggle'): void;
  onHover(id: string | null): void;
  onPointer(ray: Ray, phase: PointerPhase): void;
  onLost?(): void;
  layout?: Layout;
  cube?: { label: string; look: string; faces: Record<'front' | 'back' | 'left' | 'right' | 'top' | 'bottom', string> };
}

export type Layout = 'single' | 'quad' | 'horizontal' | 'vertical';

export type Display = ViewDisplay;

export interface Viewport {
  setDoc(doc: ModelDoc): void;
  applyChanges(changes: DocChanges): void;
  setSelection(ids: string[]): void;
  setOverlaps(ids: string[]): void;
  setStep(index: number | null): void;
  setGhost(g: Ghost | null): void;
  fit(): void;
  setView(name: ViewName): void;
  setLayout(layout: Layout): void;
  layout(): Layout;
  onLayout(fn: (layout: Layout) => void): void;
  setDisplay(display: Display): void;
  setAlone(on: boolean): void;
  alone(): boolean;
  facing(): { right: number[]; into: number[] };
  thumbnail(part: string, colour: number, px: number): Promise<string>;
  refreshColours(): void;
  refreshShapes(): void;
  resize(): void;
  dispose(): void;
}

export interface ViewModule { createViewport(host: HTMLElement, deps: ViewportDeps): Viewport }

export interface PartsPaletteDeps {
  get(path: string): Promise<unknown>;
  put(path: string, body: unknown): Promise<unknown>;
  thumbnail(part: string, colour: number, px: number): Promise<string>;
  onChoose(part: string): void;
  build?: { names(): string[]; onChange(fn: () => void): void };
  favourites?: { exportFile(): void; importFile(): void };
  onSettings?(fn: (values: Record<string, unknown>) => void): void;
  onCarry?(part: string, from: HTMLElement, own?: CarryZone): boolean;
}

export interface PartsPalette { refresh(): void; focusSearch(): void; dispose(): void }

export interface ColourPaletteDeps { get(path: string): Promise<unknown>; onChoose(code: number): void; onStar(code: number): void; favourites?: { exportFile(): void; importFile(): void } }

export interface ColourPalette { setCurrent(code: number): void; setUsed(codes: number[]): void; setFavourites(codes: number[]): void; dispose(): void }

export interface PaletteModule {
  mountPartsPalette(host: HTMLElement, deps: PartsPaletteDeps): PartsPalette;
  mountColourPalette(host: HTMLElement, deps: ColourPaletteDeps): ColourPalette;
}
