import { store, stored } from './dom';

export type LookFont = 'inter' | 'system' | 'rounded';
export type LookCorners = 'square' | 'soft' | 'round';

const FONT_KEY = 'formblocks.font';
const CORNERS_KEY = 'formblocks.corners';
const MOTION_KEY = 'formblocks.motion';
const FONTS: LookFont[] = ['inter', 'system', 'rounded'];
const CORNERS: LookCorners[] = ['square', 'soft', 'round'];
const root = document.documentElement;
const listeners = new Set<() => void>();

const said = <V extends string>(key: string, allowed: V[], first: V): V => {
  const v = stored(key);
  return allowed.includes(v as V) ? (v as V) : first;
};

export const lookFont = (): LookFont => said(FONT_KEY, FONTS, 'inter');
export const lookCorners = (): LookCorners => said(CORNERS_KEY, CORNERS, 'soft');
export const lookReduced = (): boolean => stored(MOTION_KEY) === 'reduced';

function apply(): void {
  const font = lookFont();
  const corners = lookCorners();
  if (font === 'inter') root.removeAttribute('data-font'); else root.setAttribute('data-font', font);
  if (corners === 'soft') root.removeAttribute('data-corners'); else root.setAttribute('data-corners', corners);
  if (lookReduced()) root.setAttribute('data-motion', 'reduced'); else root.removeAttribute('data-motion');
  for (const fn of listeners) fn();
}

export function setLook(change: { font?: LookFont; corners?: LookCorners; reduced?: boolean }): void {
  if (change.font) store(FONT_KEY, change.font);
  if (change.corners) store(CORNERS_KEY, change.corners);
  if (change.reduced !== undefined) store(MOTION_KEY, change.reduced ? 'reduced' : 'full');
  apply();
}

export function onLook(fn: () => void): void { listeners.add(fn); }
