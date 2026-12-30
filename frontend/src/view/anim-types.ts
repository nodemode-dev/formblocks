export const EASES = ['linear', 'in', 'out', 'in-out', 'bounce', 'spring', 'back'] as const;
export type Ease = typeof EASES[number];
export const ORDERS = ['build', 'bottom-up', 'top-down', 'inside-out', 'outside-in', 'left-right', 'front-back', 'colour', 'random'] as const;
export type Order = typeof ORDERS[number];
export const GROUPS = ['part', 'step', 'layer', 'colour'] as const;
export type Group = typeof GROUPS[number];

export interface Recipe {
  order: Order;
  group: Group;
  /** Seconds one part or group takes, the share of it the next one overlaps (0 to 0.95), and the pause between groups. */
  each: number;
  overlap: number;
  pause: number;
  /** Where a part comes from, in LDU: across (view's right or model X), up, toward the viewer (or the model's front). */
  from: { across: number; up: number; toward: number; space: 'view' | 'model' };
  /** Extra outward distance from the model's middle, random spread, turns round the model, own turn and tip in degrees. */
  outward: number;
  scatter: number;
  spiral: number;
  spin: number;
  tip: number;
  size: number;
  opacity: number;
  ease: Ease;
  /** The part's edges while it moves, how much earlier groups dim, and whether parts still to come show as faint outlines. */
  edges: 'part' | 'accent';
  dim: number;
  ghost: boolean;
}

export interface CustomType { id: string; name: string; description: string; builtIn: boolean; recipe: Recipe }

export type ClipType = string;
export interface ClipScope { what: 'all' | 'steps' | 'colours' | 'parts'; steps?: [number, number]; colours?: number[]; parts?: string[] }
export interface Clip {
  id: string;
  type: ClipType;
  scope: ClipScope;
  /** Seconds; null for the type's own length. */
  length: number | null;
  speed: number;
  reverse: boolean;
  delay: number;
  hold: number;
  join: { how: 'cut' | 'fade' | 'overlap'; seconds: number };
}

export interface PathKey { position: number[]; target: number[]; fov: number; at: number }
export interface CameraPath { id: string; name: string; smooth: boolean; closed: boolean; steady: boolean; keys: PathKey[]; scene?: { keys: PathKey[] } }

export type CameraSource =
  | { kind: 'path'; path: string; reverse?: boolean }
  | { kind: 'view'; view: string }
  | { kind: 'orbit'; turns: number; height: number; distance: number }
  | { kind: 'follow'; distance: number }
  | { kind: 'free' };
export interface CameraItem { id: string; start: number; length: number; ease: Ease; blend: number; source: CameraSource }

/** Where parts are at one time, from their own place in the model: a shift in LDU and a turn in degrees, in LDraw axes. */
export interface MoveKey { at: number; shift: number[]; axis: number[]; angle: number; ease: Ease | 'hold' }
/** Parts that move together by keys; a part in several is carried by the first and moves on it by the next. */
export interface Movement { id: string; parts: string[]; about: number[]; keys: MoveKey[] }

export interface Animation {
  id: string;
  name: string;
  clips: Clip[];
  camera: CameraItem[];
  loop: boolean;
  /** Seconds the last frame stays, in real time whatever the speed. */
  endHold: number;
  moves?: Movement[];
}

export interface AnimationPreset { id: string; name: string; description: string; builtIn: boolean; animation: Animation; types: CustomType[] }
