import * as THREE from 'three';
import { Backdrops, tileBackdrop, type Backdrop } from './backdrop';
import { Beams } from './beams';
import type { Rig } from './lights';
import { setEdgeLight } from './materials';
import { FLOOR_ALBEDO, floorAlbedo, SceneFloor } from './scene-floor';
import type { SceneLight, SceneSettings, SceneState } from './scene-types';
import { softShadows } from './soft-shadows';
import { coarse } from './touch-hub';

export const PLAIN_SETTINGS: SceneSettings = { studio: true, ambient: 100, exposure: 0, shadows: 'off', background: 'display', lights: true };
export const LUX_PER_CANDELA = 1 / 0.0004 ** 2;
export const SOFT_SIZE = 0.15;
const NEAREST = 20;
const COST = { point: 2, spot: 1, sun: 1 } as const;
const MOST = 4;
const MOST_TOUCH = 2;
const MAP = { off: 0, low: 1024, medium: 2048, high: 4096 } as const;
const MAP_MANY = 3072;
const SPOT_WIDEST = Math.PI * 0.42;
const FULL_LIGHT = 3.3;
const EDGE_LEAST = 0.12;

export type LightDraft = { name: string } & Partial<SceneLight>;

export interface LightReport { most: number; casting: string[]; plain: string[] }

export interface SceneLightsHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  rig: Rig;
  model: THREE.Object3D;
  redraw(): void;
}

export interface PrepareLook { floor?: boolean; clear?: boolean; depth?: boolean }

type Lamp = THREE.PointLight | THREE.SpotLight | THREE.DirectionalLight;

const reachOf = (l: SceneLight): number => Math.hypot(...[0, 1, 2].map((i) => (l.scene.position[i] ?? 0) - (l.scene.target[i] ?? 0)));

function intensityFor(l: SceneLight, power: number): number {
  const lux = Math.PI * (power / 50) ** 2;
  return l.kind === 'sun' ? lux : lux * (Math.max(reachOf(l), NEAREST) * 0.0004) ** 2;
}

/** The light a preview draws: the fields given over the light as it stands, its brightness worked out again when only its strength or its kind changed. */
export function drafted(was: SceneLight | undefined, change: LightDraft): SceneLight | null {
  if (!was && (!change.kind || !change.scene)) return null;
  const base: SceneLight = was ?? { name: change.name, kind: 'point', position: [], target: [], intensity: 0, power: 50, colour: '#FFFFFF', angle: 45, enabled: true, shadow: true, softness: 0.5, range: 0, beam: 0, scene: { position: [], target: [] } };
  const next: SceneLight = { ...base, ...change, scene: { ...base.scene, ...change.scene } };
  if (change.intensity !== undefined) return next;
  if (change.power !== undefined || (change.kind !== undefined && change.kind !== was?.kind) || !was) next.intensity = intensityFor(next, next.power);
  return next;
}

/** Everything a drawing needs of one light, in the scene's units. */
export function lampOf(l: SceneLight): { colour: THREE.Color; strength: number; radius: number; half: number; core: number; distance: number } {
  const soft = THREE.MathUtils.clamp(l.softness, 0, 1);
  const half = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(l.angle, 1, 179)) / 2;
  return {
    colour: new THREE.Color(l.colour),
    strength: l.kind === 'sun' ? l.intensity : l.intensity * LUX_PER_CANDELA,
    radius: SOFT_SIZE * soft * (l.kind === 'sun' ? 1 : reachOf(l)),
    half,
    core: Math.max(soft, 0.02),
    distance: l.kind === 'sun' ? 0 : l.range,
  };
}

export class SceneLights {
  readonly group = new THREE.Group();
  private readonly floor = new SceneFloor();
  private readonly lamps = new Map<string, Lamp>();
  private readonly backdrops = new Backdrops();
  private readonly beams = new Beams();
  private readonly watchers = new Set<() => void>();
  private state: SceneState = { lights: [], cameras: [], settings: PLAIN_SETTINGS };
  private drafts = new Map<string, LightDraft>();
  private draftSettings: Partial<SceneSettings> = {};
  private lights: SceneLight[] = [];
  private now: SceneSettings = PLAIN_SETTINGS;
  private drawn = '';
  private told: LightReport;
  private stale = true;
  private suspended = false;
  private readonly fitted = new THREE.Sphere();
  private readonly sphere = new THREE.Sphere();
  private readonly dir = new THREE.Vector3();
  private readonly back = new THREE.Color();
  private readonly most: number;

  constructor(private readonly host: SceneLightsHost) {
    softShadows();
    this.group.name = 'scene-lights';
    this.group.visible = false;
    this.group.add(this.floor.mesh, this.beams.group);
    this.most = coarse() ? MOST_TOUCH : MOST;
    this.told = { most: this.most, casting: [], plain: [] };
  }

  set(state: SceneState): void {
    this.state = state;
    this.drafts.clear();
    this.draftSettings = {};
    this.update();
  }

  preview(light: LightDraft | null): void {
    if (light) this.drafts.set(light.name, light);
    else this.drafts.clear();
    this.update();
  }

  previewSettings(change: Partial<SceneSettings> | null): void {
    this.draftSettings = change ? { ...this.draftSettings, ...change } : {};
    this.update();
  }

  report(): LightReport { return this.told; }

  onReport(fn: () => void): () => void {
    this.watchers.add(fn);
    return () => { this.watchers.delete(fn); };
  }

  settings(): SceneSettings { return this.now; }

  /** The lights as they are drawn: on, with every preview in. */
  lit(): SceneLight[] { return this.active ? this.lights : []; }

  get exposure(): number { return this.suspended ? 1 : 2 ** this.now.exposure; }

  get active(): boolean { return !this.suspended && !this.host.rig.flat && this.lights.length > 0; }

  backdrop(): Backdrop | null {
    const kind = this.now.background;
    return this.suspended || kind === 'display' ? null : this.backdrops.of(kind, this.lights);
  }

  /** The model changed: its shadows are drawn again with the next frame. */
  moved(): void { this.stale = true; }

  /** Called before each drawing; answers what puts the renderer back. */
  prepare(box: THREE.Box3, look: PrepareLook = {}): () => void {
    const { renderer, rig } = this.host;
    const on = this.active;
    this.group.visible = on;
    this.floor.mesh.visible = false;
    setEdgeLight(this.edgeLight());
    if (!on) return () => setEdgeLight(1);
    box.getBoundingSphere(this.sphere);
    this.sphere.radius = Math.max(this.sphere.radius, 20);
    const casts = this.told.casting.length > 0;
    if (casts) {
      if (this.stale || !this.sphere.center.equals(this.fitted.center) || this.sphere.radius !== this.fitted.radius) {
        this.fitted.copy(this.sphere);
        this.stale = false;
        this.fit();
        this.receivers();
      }
    }
    if (look.floor !== false) {
      let sky = 0;
      for (const child of rig.group.children) if (child instanceof THREE.HemisphereLight) sky = child.intensity;
      const suns = this.lights.filter((l) => l.kind === 'sun' && this.lamps.get(l.name)?.castShadow).length;
      const studio: [number, number] = !rig.key.visible ? [-1, -1] : look.depth ? [0, -1] : [suns, suns + 1];
      this.floor.place({ sphere: this.sphere, y: box.min.y, ambient: sky, studio,back: this.backColour(), albedo: this.floorAlbedo(), clear: look.clear === true, depth: look.depth === true });
    }
    this.beams.stand(look.floor === false ? -Infinity : box.min.y);
    const { enabled, type } = renderer.shadowMap;
    renderer.shadowMap.enabled = casts || enabled;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    return () => {
      renderer.shadowMap.enabled = enabled;
      renderer.shadowMap.type = type;
      this.floor.mesh.visible = false;
      setEdgeLight(1);
    };
  }

  /** Lights one picture; a manual's picture is lit as printed instructions are, whatever the scene. */
  forPicture(box: THREE.Box3, look: { manual: boolean; ground: boolean; background: 'scene' | 'white' | 'transparent' }): () => void {
    const { scene } = this.host;
    const background = scene.background;
    this.suspended = look.manual;
    this.rescale();
    this.moved();
    const backdrop = look.background === 'scene' ? this.backdrop() : null;
    if (backdrop) scene.background = backdrop.texture;
    const undo = this.prepare(box, { floor: look.ground, clear: look.background === 'transparent' });
    return () => {
      undo();
      tileBackdrop(scene.background, null);
      scene.background = background;
      this.suspended = false;
      this.rescale();
      this.moved();
    };
  }

  dispose(): void {
    for (const lamp of this.lamps.values()) this.drop(lamp);
    this.lamps.clear();
    this.floor.dispose();
    this.beams.dispose();
    this.backdrops.dispose();
    this.watchers.clear();
    this.group.removeFromParent();
    if (current === this) current = null;
  }

  private update(): void {
    this.now = { ...PLAIN_SETTINGS, ...this.state.settings, ...this.draftSettings };
    const named = new Map(this.state.lights.map((l) => [l.name, l]));
    for (const [name, change] of this.drafts) {
      const made = drafted(named.get(name), change);
      if (made) named.set(name, made);
    }
    this.lights = this.now.lights ? [...named.values()].filter((l) => l.enabled) : [];
    const key = JSON.stringify([this.now, this.lights]);
    if (key === this.drawn) return;
    this.drawn = key;
    this.rescale();
    this.build();
    this.stale = true;
    this.host.redraw();
  }

  private rescale(): void {
    const k = this.exposure;
    const plain = this.suspended;
    this.host.rig.scale(plain || this.now.studio ? k : 0, plain ? 1 : (this.now.ambient / 100) * k);
    for (const l of this.lights) {
      const lamp = this.lamps.get(l.name);
      if (lamp) lamp.intensity = lampOf(l).strength * k;
    }
    this.beams.set(plain ? [] : this.lights, k);
  }

  private build(): void {
    const casting: string[] = [];
    const plain: string[] = [];
    let spent = 0;
    const wanted = new Set(this.lights.map((l) => l.name));
    for (const [name, lamp] of this.lamps) if (!wanted.has(name)) { this.drop(lamp); this.lamps.delete(name); }
    for (const l of this.lights) {
      const lamp = this.lampFor(l);
      const made = lampOf(l);
      lamp.color.copy(made.colour);
      lamp.intensity = made.strength * this.exposure;
      lamp.position.fromArray(l.scene.position);
      if (!(lamp instanceof THREE.DirectionalLight)) { lamp.distance = made.distance; lamp.decay = 2; }
      if (lamp instanceof THREE.SpotLight) { lamp.angle = made.half; lamp.penumbra = made.core; }
      if (!(lamp instanceof THREE.PointLight)) lamp.target.position.fromArray(l.scene.target);
      const asks = l.shadow && this.now.shadows !== 'off';
      const casts = asks && spent + COST[l.kind] <= this.most;
      if (casts) spent += COST[l.kind];
      if (asks) (casts ? casting : plain).push(l.name);
      if (!casts && lamp.castShadow) this.forget(lamp);
      lamp.castShadow = casts;
      lamp.shadow.autoUpdate = false;
    }
    for (const lamp of this.lamps.values()) {
      lamp.updateMatrixWorld(true);
      if (!(lamp instanceof THREE.PointLight)) lamp.target.updateMatrixWorld(true);
    }
    const was = JSON.stringify(this.told);
    this.told = { most: this.most, casting, plain };
    if (JSON.stringify(this.told) !== was) for (const fn of this.watchers) fn();
  }

  private lampFor(l: SceneLight): Lamp {
    const had = this.lamps.get(l.name);
    const kind = l.kind === 'sun' ? THREE.DirectionalLight : l.kind === 'spot' ? THREE.SpotLight : THREE.PointLight;
    if (had instanceof kind) return had;
    if (had) this.drop(had);
    const lamp = new kind();
    lamp.name = l.name;
    this.lamps.set(l.name, lamp);
    this.group.add(lamp);
    if (!(lamp instanceof THREE.PointLight)) this.group.add(lamp.target);
    return lamp;
  }

  private forget(lamp: Lamp): void {
    lamp.shadow.map?.depthTexture?.dispose();
    lamp.shadow.map?.dispose();
    lamp.shadow.map = null;
  }

  private drop(lamp: Lamp): void {
    this.forget(lamp);
    if (!(lamp instanceof THREE.PointLight)) lamp.target.removeFromParent();
    lamp.removeFromParent();
    lamp.dispose();
  }

  private fit(): void {
    const { center, radius: r } = this.sphere;
    const asked = MAP[this.now.shadows];
    const size = Math.min(this.told.casting.length > 2 ? Math.min(asked, MAP_MANY) : asked, this.host.renderer.capabilities.maxTextureSize);
    for (const l of this.lights) {
      const lamp = this.lamps.get(l.name);
      if (!lamp?.castShadow) continue;
      const shadow = lamp.shadow;
      const side = lamp instanceof THREE.PointLight ? size / 2 : size;
      if (shadow.mapSize.x !== side) {
        shadow.mapSize.set(side, side);
        this.forget(lamp);
      }
      const camera = shadow.camera;
      const soft = THREE.MathUtils.clamp(l.softness, 0, 1);
      const spread = Math.max(SOFT_SIZE * soft * r * 0.3, 0);
      let texel: number;
      if (lamp instanceof THREE.DirectionalLight && camera instanceof THREE.OrthographicCamera) {
        this.dir.fromArray(l.scene.position).sub(lamp.target.position.fromArray(l.scene.target)).normalize();
        if (this.dir.lengthSq() === 0) this.dir.set(0, 1, 0);
        lamp.target.position.copy(center);
        lamp.position.copy(center).addScaledVector(this.dir, r * 3);
        lamp.updateMatrixWorld(true);
        lamp.target.updateMatrixWorld(true);
        const half = r * 1.05;
        Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: r * 1.5, far: r * 14 });
        texel = (half * 2) / side;
        shadow.bias = -texel / (r * 12.5);
      } else if (camera instanceof THREE.PerspectiveCamera) {
        const away = lamp.position.distanceTo(center);
        camera.near = Math.max(away - r * 1.3, away * 0.02, 1);
        camera.far = lamp instanceof THREE.DirectionalLight ? r : lamp.distance || away + r * 12;
        camera.far = Math.max(camera.far, camera.near * 1.01);
        let tan = 1;
        if (lamp instanceof THREE.SpotLight) {
          lamp.shadow.focus = Math.min(1, SPOT_WIDEST / lamp.angle);
          tan = Math.tan(lamp.angle * lamp.shadow.focus);
        }
        const at = Math.max(away, camera.near);
        texel = (2 * tan * at) / side;
        shadow.bias = (-texel * camera.near * camera.far) / ((camera.far - camera.near) * at * at);
      } else continue;
      camera.updateProjectionMatrix();
      shadow.normalBias = texel * 1.5;
      shadow.radius = Math.max(1.5, Math.min(spread / texel, side * 0.03));
      shadow.needsUpdate = true;
    }
  }

  private receivers(): void {
    this.host.model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.shine) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.onBeforeShadow = this.before;
      mesh.onAfterShadow = this.after;
    });
  }

  private readonly before = (_r: unknown, object: THREE.Object3D, _c: unknown, _s: unknown, _g: unknown, depth: THREE.Material, group: unknown): void => {
    const material = (object as THREE.Mesh).material;
    const own = Array.isArray(material) ? material[(group as THREE.GeometryGroup | null)?.materialIndex ?? 0] : material;
    if (this.active && own?.transparent) depth.depthWrite = false;
  };

  private readonly after = (_r: unknown, _o: unknown, _c: unknown, _s: unknown, _g: unknown, depth: THREE.Material): void => {
    depth.depthWrite = true;
  };

  private edgeLight(): number {
    if (this.suspended || this.host.rig.flat || (!this.lights.length && this.now.studio && this.now.ambient === 100 && this.now.exposure === 0)) return 1;
    let sum = 0;
    for (const child of this.host.rig.group.children) if (child instanceof THREE.Light && child.visible) sum += child.intensity;
    for (const l of this.lights) sum += (l.kind === 'sun' ? l.intensity : l.intensity / (Math.max(reachOf(l), NEAREST) * 0.0004) ** 2) * this.exposure * 0.6;
    return THREE.MathUtils.clamp(sum / FULL_LIGHT, EDGE_LEAST, 1);
  }

  private backColour(): THREE.Color {
    const shown = this.host.scene.background;
    const made = this.backdrop();
    if (made && shown === made.texture) return this.back.copy(made.floor);
    if (shown instanceof THREE.Color) return this.back.copy(shown);
    return this.back.setRGB(0.02, 0.02, 0.02);
  }

  /** How much of the light that falls on the floor is seen over the background as it is now; a light one shows shadows only. */
  floorAlbedo(): number {
    const made = this.backdrop();
    if (made && this.host.scene.background === made.texture) return made.dark ? FLOOR_ALBEDO : 0;
    return floorAlbedo(this.backColour());
  }
}

let current: SceneLights | null = null;
const waiting = new Set<(l: SceneLights) => void>();

export function sceneLights(): SceneLights | null {
  return current;
}

export function whenSceneLights(fn: (l: SceneLights) => void): void {
  if (current) fn(current);
  else waiting.add(fn);
}

export function shareSceneLights(lights: SceneLights): void {
  current = lights;
  for (const fn of waiting) fn(lights);
  waiting.clear();
}
