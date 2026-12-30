import type { SurfaceSpec } from './surface';

/** What the panels may ask of the view's materials. */
export interface SurfacePort {
  /** Resolves when a material can be shown, so it is put on only then. */
  load(id: string): Promise<void>;
  /** Reads a material again after its recipe changed. */
  forget(id: string): void;
  /** Shows a material as it would lie, while a slider is held; the next change of the model puts it right. */
  preview(was: SurfaceSpec, next: SurfaceSpec): void;
  /** While a material is chosen the selected parts are marked by their edges only, or the wash would hide it. */
  choosing(on: boolean): void;
}

let port: SurfacePort | null = null;

export function shareSurfaces(p: SurfacePort): void { port = p; }
export function surfacePort(): SurfacePort | null { return port; }
