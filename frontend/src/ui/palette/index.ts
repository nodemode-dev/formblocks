import { createPartsPalette } from './parts-palette';
import type { PartsDeps, PartsPalette } from './types';

export type { PartsDeps, PartsPalette } from './types';
export { PART_DRAG_TYPE } from './tile';

export function mountPartsPalette(host: HTMLElement, deps: PartsDeps): PartsPalette {
  return createPartsPalette(host, deps);
}
