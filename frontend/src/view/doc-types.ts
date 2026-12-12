export interface ViewPlacement {
  id: string;
  part: string;
  colour: number;
  position: number[];
  rotation: number[];
  hidden: boolean;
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

export type ViewName = 'iso' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export interface ViewDisplay {
  background: 'theme' | 'white' | 'solid' | 'gradient';
  colour: string;
  style: 'edges' | 'shaded' | 'flat' | 'wireframe' | 'xray';
  highlight: 'tint' | 'outline' | 'off';
  lighting: 'studio' | 'bright' | 'dramatic';
  grid: boolean;
  axes: boolean;
  smooth: boolean;
}

export const DISPLAY: ViewDisplay = { background: 'theme', colour: '#2a2d33', style: 'edges', highlight: 'tint', lighting: 'studio', grid: true, axes: true, smooth: true };
