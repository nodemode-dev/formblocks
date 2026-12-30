import { onScene, refreshScene, sceneState } from '../../view/scene-link';
import { sceneLights } from '../../view/scene-lights';
import type { ScenePlace } from '../../view/scene-objects';
import type { SceneCamera, SceneLight, SceneSettings, SceneState, SceneThing } from '../../view/scene-types';
import { cameraReported } from '../camera-sync';
import { runFor } from '../run';

type Watcher = () => void;

let state: SceneState = sceneState();
let chosen: SceneThing | null = null;
let naming: { from: SceneThing; to: string } | null = null;
const watchers = new Set<Watcher>();

export const scene = (): SceneState => state;
export const chosenThing = (): SceneThing | null => chosen;

const names = (what: SceneThing['what'], s: SceneState): string[] => (what === 'light' ? s.lights : s.cameras).map((x) => x.name);

export const lightNamed = (name: string): SceneLight | null => state.lights.find((l) => l.name === name) ?? null;
export const cameraNamed = (name: string): SceneCamera | null => state.cameras.find((c) => c.name === name) ?? null;
export const chosenLight = (): SceneLight | null => (chosen?.what === 'light' ? lightNamed(chosen.name) : null);
export const chosenCamera = (): SceneCamera | null => (chosen?.what === 'camera' ? cameraNamed(chosen.name) : null);

function tell(): void {
  for (const fn of watchers) fn();
}

/** Calls fn at once and after every change of the lights, cameras, settings or choice. */
export function onSceneUi(fn: Watcher): () => void {
  watchers.add(fn);
  fn();
  return () => { watchers.delete(fn); };
}

export function choose(thing: SceneThing | null): void {
  if (thing?.what === chosen?.what && thing?.name === chosen?.name) return;
  chosen = thing;
  tell();
}

onScene((s) => {
  state = s;
  if (naming && chosen?.what === naming.from.what && chosen.name === naming.from.name && names(chosen.what, s).includes(naming.to)) chosen = { what: chosen.what, name: naming.to };
  if (chosen && !names(chosen.what, s).includes(chosen.name)) chosen = null;
  naming = null;
  tell();
});

const patched = <T extends { name: string }>(list: T[], name: string, change: Partial<T>): T[] => list.map((x) => (x.name === name ? { ...x, ...change } : x));

/** Sends a change; until the engine answers the window shows what was asked for, and a refusal puts the truth back. */
async function send(command: string, params: Record<string, unknown>, guess: Partial<SceneState> | null): Promise<unknown> {
  if (guess) {
    state = { ...state, ...guess };
    tell();
  }
  const answer = await runFor(command, params);
  if (!answer) {
    sceneLights()?.preview(null);
    sceneLights()?.previewSettings(null);
    if (guess) void refreshScene();
    return null;
  }
  return answer.result;
}

export function setLight(name: string, change: Partial<SceneLight>, params: Record<string, unknown> = change): Promise<unknown> {
  return send('lights.set', { name, ...params }, { lights: patched(state.lights, name, change) });
}

export function setCamera(name: string, change: Partial<SceneCamera>, params: Record<string, unknown> = change): Promise<unknown> {
  return send('cameras.set', { name, ...params }, { cameras: patched(state.cameras, name, change) });
}

export function setScene(change: Partial<SceneSettings>): Promise<unknown> {
  return send('scene.set', change, { settings: { ...state.settings, ...change } });
}

export function placeThing(thing: SceneThing, place: Partial<ScenePlace>): Promise<unknown> {
  if (thing.what === 'light') {
    const l = lightNamed(thing.name);
    return setLight(thing.name, l ? { scene: { ...l.scene, ...place } } : {}, { ...place, axes: 'scene' });
  }
  const c = cameraNamed(thing.name);
  const { position, target } = place;
  return setCamera(thing.name, c ? { scene: { ...c.scene, ...place } } : {}, { ...(position ? { position } : {}), ...(target ? { focus: target } : {}), axes: 'scene' });
}

export async function addLight(kind: SceneLight['kind']): Promise<void> {
  const made = await send('lights.add', { kind }, null) as { light?: SceneLight } | null;
  if (made?.light) await landed({ what: 'light', name: made.light.name });
}

export async function addCamera(): Promise<string | null> {
  await cameraReported();
  const made = await send('cameras.add', {}, null) as { camera?: SceneCamera } | null;
  if (!made?.camera) return null;
  await landed({ what: 'camera', name: made.camera.name });
  return made.camera.name;
}

async function landed(thing: SceneThing): Promise<void> {
  if (!names(thing.what, state).includes(thing.name)) await refreshScene();
  choose(thing);
}

export async function duplicateThing(thing: SceneThing): Promise<void> {
  const made = await send(thing.what === 'light' ? 'lights.duplicate' : 'cameras.duplicate', { name: thing.name }, null) as { light?: SceneLight; camera?: SceneCamera } | null;
  const name = made?.light?.name ?? made?.camera?.name;
  if (name) await landed({ what: thing.what, name });
}

export function removeThing(thing: SceneThing): void {
  if (chosen?.what === thing.what && chosen.name === thing.name) choose(null);
  void send(thing.what === 'light' ? 'lights.remove' : 'views.delete', { name: thing.name }, null);
}

export function renameThing(thing: SceneThing, to: string): void {
  naming = { from: thing, to };
  void send(thing.what === 'light' ? 'lights.set' : 'cameras.set', { name: thing.name, rename: to }, null).then((ok) => { if (!ok) { naming = null; tell(); } });
}

export function moveCamera(name: string, to: number): void {
  const list = state.cameras.filter((c) => c.name !== name);
  const one = cameraNamed(name);
  if (one) list.splice(to, 0, one);
  void send('views.move', { name, to: to + 1 }, { cameras: list });
}

export function aimThing(thing: SceneThing): void {
  void send(thing.what === 'light' ? 'lights.aim' : 'cameras.aim', { name: thing.name, selection: true }, null);
}

let setup: { rig: string; names: string } | null = null;

export async function useSetup(rig: string): Promise<boolean> {
  const made = await send('lights.setup', { rig }, null) as { added?: string[] } | null;
  if (!made) return false;
  setup = { rig, names: (made.added ?? []).join('\n') };
  choose(null);
  tell();
  return true;
}

/** The ready-made lighting that is on, as far as the lights still are its own. */
export function setupNow(): string | null {
  if (state.settings.environment) return null;
  const lit = state.lights.map((l) => l.name).join('\n');
  if (setup && setup.names === lit && (setup.rig !== 'built-in' || state.settings.studio)) return setup.rig;
  return !state.lights.length && state.settings.studio ? 'built-in' : null;
}
