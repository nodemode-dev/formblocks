import type { SurfaceSpec } from './surface';

export interface ViewPlacement {
  id: string;
  part: string;
  colour: number;
  position: number[];
  rotation: number[];
  hidden: boolean;
  frozen?: boolean;
  glow?: number;
  glow_colour?: string;
  material?: SurfaceSpec | null;
  use?: boolean;
  submodel: string | null;
  step: number | null;
  matrix?: number[];
}

export interface ViewSubmodel {
  key: string;
  name: string;
  main?: boolean;
  placements?: ViewPlacement[];
  steps?: Array<{ placements: string[] }>;
}

export interface ViewState {
  submodel?: string;
  editing?: string[];
  path?: string | null;
  revision?: number;
}

export interface ViewDoc extends ViewState {
  model: { main: ViewSubmodel; submodels: ViewSubmodel[] };
}

export interface ViewChanges extends ViewState {
  reset?: boolean;
  doc?: ViewDoc;
  added?: ViewPlacement[];
  changed?: ViewPlacement[];
  removed?: string[];
  submodels?: ViewSubmodel[];
  removedSubmodels?: string[];
  order?: string[];
  mainKey?: string;
}

export interface ViewColour {
  code: number;
  value: string;
  edge: string;
  alpha: number;
  finish?: string;
  luminance?: number;
}

export interface GhostSpec {
  part: string;
  colour: number;
  position: number[];
  rotation: number[];
  blocked?: boolean;
  marks?: number[][];
}

export interface PointerRay {
  origin: [number, number, number];
  dir: [number, number, number];
}

export type PointerPhase = 'move' | 'commit' | 'cancel';

export type ViewName = 'iso' | 'isoBack' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export interface ViewDisplay {
  background: 'theme' | 'white' | 'solid' | 'gradient';
  colour: string;
  style: 'edges' | 'shaded' | 'flat' | 'wireframe' | 'xray';
  highlight: 'tint' | 'outline' | 'off';
  lighting: 'studio' | 'bright' | 'dramatic';
  grid: boolean;
  axes: boolean;
  smooth: boolean;
  colour2: string;
  brightness: number;
  edges: 'part' | 'black' | 'grey' | 'white';
  edge_width: number;
  grid_colour: string;
  grid_strength: number;
  grid_major: number;
  ground: boolean;
  ground_colour: string;
  cube: boolean;
  realistic: boolean;
  realistic_quality: 'low' | 'medium' | 'high';
  render_width: number;
  render_height: number;
  render_samples: number;
}

export const DISPLAY: ViewDisplay = {
  background: 'theme', colour: '#2a2d33', colour2: 'auto', style: 'edges', highlight: 'tint', lighting: 'studio', brightness: 100,
  edges: 'part', edge_width: 100, grid: true, axes: true, smooth: true, grid_colour: 'theme', grid_strength: 100, grid_major: 10,
  ground: false, ground_colour: '#3a3f47', cube: true,
  realistic: false, realistic_quality: 'medium', render_width: 1920, render_height: 1080, render_samples: 256,
};
