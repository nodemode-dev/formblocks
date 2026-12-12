import type { Colour, DocChanges, ModelDoc, Ray } from '../io/api';

export type PointerPhase = 'move' | 'commit' | 'cancel';
export type ViewName = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export interface Ghost { part: string; colour: number; position: number[]; rotation: number[]; blocked: boolean; snapped: boolean; marks?: number[][] }

export interface ViewportDeps {
  fetchMesh(part: string): Promise<ArrayBuffer>;
  colours(): Promise<Colour[]>;
  onPick(ids: string[], mode: 'set' | 'add' | 'toggle'): void;
  onHover(id: string | null): void;
  onPointer(ray: Ray, phase: PointerPhase): void;
  layout?: Layout;
  cube?: { label: string; look: string; faces: Record<'front' | 'back' | 'left' | 'right' | 'top' | 'bottom', string> };
}

export type Layout = 'single' | 'quad' | 'horizontal' | 'vertical';

export interface Display {
  background: 'theme' | 'white' | 'solid' | 'gradient';
  colour: string;
  style: 'edges' | 'shaded' | 'flat' | 'wireframe' | 'xray';
  highlight: 'tint' | 'outline' | 'off';
  lighting: 'studio' | 'bright' | 'dramatic';
  grid: boolean;
  axes: boolean;
  smooth: boolean;
}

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
}

export interface PartsPalette { refresh(): void; focusSearch(): void; dispose(): void }

export interface ColourPaletteDeps { get(path: string): Promise<unknown>; onChoose(code: number): void; onStar(code: number): void }

export interface ColourPalette { setCurrent(code: number): void; setUsed(codes: number[]): void; setFavourites(codes: number[]): void; dispose(): void }

export interface PaletteModule {
  mountPartsPalette(host: HTMLElement, deps: PartsPaletteDeps): PartsPalette;
  mountColourPalette(host: HTMLElement, deps: ColourPaletteDeps): ColourPalette;
}
