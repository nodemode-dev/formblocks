import { store, stored } from './dom';

export type LookFont = 'inter' | 'system' | 'rounded';
export type LookCorners = 'square' | 'soft' | 'round';
export type LookDensity = 'compact' | 'regular' | 'roomy';

export const LOOK_EVENT = 'formblocks:look';

const FONT_KEY = 'formblocks.font';
const CORNERS_KEY = 'formblocks.corners';
const MOTION_KEY = 'formblocks.motion';
const DENSITY_KEY = 'formblocks.density';
const FONTS: LookFont[] = ['inter', 'system', 'rounded'];
const CORNERS: LookCorners[] = ['square', 'soft', 'round'];
const DENSITIES: LookDensity[] = ['compact', 'regular', 'roomy'];
const root = document.documentElement;
const listeners = new Set<() => void>();

const said = <V extends string>(key: string, allowed: V[], first: V): V => {
  const v = stored(key);
  return allowed.includes(v as V) ? (v as V) : first;
};

export const lookFont = (): LookFont => said(FONT_KEY, FONTS, 'inter');
export const lookCorners = (): LookCorners => said(CORNERS_KEY, CORNERS, 'soft');
export const lookReduced = (): boolean => stored(MOTION_KEY) === 'reduced';
export const lookDensity = (): LookDensity => said(DENSITY_KEY, DENSITIES, 'regular');

function apply(): void {
  const font = lookFont();
  const corners = lookCorners();
  const density = lookDensity();
  if (font === 'inter') root.removeAttribute('data-font'); else root.setAttribute('data-font', font);
  if (corners === 'soft') root.removeAttribute('data-corners'); else root.setAttribute('data-corners', corners);
  if (density === 'regular') root.removeAttribute('data-density'); else root.setAttribute('data-density', density);
  if (lookReduced()) root.setAttribute('data-motion', 'reduced'); else root.removeAttribute('data-motion');
  for (const fn of listeners) fn();
  document.dispatchEvent(new Event(LOOK_EVENT));
}

export function setLook(change: { font?: LookFont; corners?: LookCorners; density?: LookDensity; reduced?: boolean }): void {
  if (change.font) store(FONT_KEY, change.font);
  if (change.corners) store(CORNERS_KEY, change.corners);
  if (change.density) store(DENSITY_KEY, change.density);
  if (change.reduced !== undefined) store(MOTION_KEY, change.reduced ? 'reduced' : 'full');
  apply();
}

export function onLook(fn: () => void): void { listeners.add(fn); }
