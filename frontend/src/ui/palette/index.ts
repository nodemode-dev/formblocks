import { createColourPalette } from './colour-palette';
import { createPartsPalette } from './parts-palette';
import type { ColourDeps, ColourPalette, PartsDeps, PartsPalette } from './types';

export type { ColourDeps, ColourPalette, PartsDeps, PartsPalette } from './types';
export { PART_DRAG_TYPE } from './tile';

export function mountPartsPalette(host: HTMLElement, deps: PartsDeps): PartsPalette {
  return createPartsPalette(host, deps);
}

export function mountColourPalette(host: HTMLElement, deps: ColourDeps): ColourPalette {
  return createColourPalette(host, deps);
}
