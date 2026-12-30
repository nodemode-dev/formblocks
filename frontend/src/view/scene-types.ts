export type LightKind = 'point' | 'spot' | 'sun';

/** A light of the model, as `lights.list` answers it; `scene` holds the same places in the view's axes. */
export interface SceneLight {
  name: string;
  kind: LightKind;
  position: number[];
  target: number[];
  intensity: number;
  power: number;
  colour: string;
  angle: number;
  enabled: boolean;
  shadow: boolean;
  softness: number;
  range: number;
  /** How much a spot's cone shows in the air, 0 to 1. */
  beam: number;
  scene: { position: number[]; target: number[] };
}

export type Aspect = 'free' | '16:9' | '9:16' | '1:1' | '4:3' | 'page';

/** A camera of the model: a saved view with what a camera adds. */
export interface SceneCamera {
  name: string;
  projection: 'perspective' | 'orthographic';
  fov: number;
  lens: number;
  position: number[];
  focus: number[];
  up: number[];
  roll: number;
  aperture: number;
  opening: number;
  focus_distance: number;
  aspect: Aspect;
  scene: { position: number[]; target: number[]; up: number[] };
}

export interface SceneSettings {
  studio: boolean;
  ambient: number;
  exposure: number;
  shadows: 'off' | 'low' | 'medium' | 'high';
  background: 'display' | 'studio' | 'sky' | 'dark' | 'white' | 'environment';
  lights: boolean;
  /** The photographed place whose light falls on the model, or nothing for the studio. */
  environment: string;
  environment_turn: number;
  environment_light: number;
  /** none, plain, checker, or a material's id. */
  floor: string;
  floor_colour: string;
  floor_second: string;
  floor_gloss: number;
  floor_size: number;
  glow: number;
  halo: number;
  halo_size: number;
  glow_light: number;
}

export interface SceneState { lights: SceneLight[]; cameras: SceneCamera[]; settings: SceneSettings }

export type SceneThing = { what: 'light' | 'camera'; name: string };
