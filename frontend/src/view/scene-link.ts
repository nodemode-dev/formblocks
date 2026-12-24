import { api } from '../io/api';
import { live } from '../io/live';
import { PLAIN_SETTINGS, whenSceneLights } from './scene-lights';
import type { SceneState } from './scene-types';

let state: SceneState = { lights: [], cameras: [], settings: { ...PLAIN_SETTINGS } };
let key = '';
let asking: Promise<void> | null = null;
let again = false;
const watchers = new Set<(s: SceneState) => void>();

export function sceneState(): SceneState {
  return state;
}

export function onScene(fn: (s: SceneState) => void): () => void {
  watchers.add(fn);
  fn(state);
  return () => { watchers.delete(fn); };
}

async function ask(): Promise<void> {
  do {
    again = false;
    const next = (await api.run('scene.state')).result as SceneState | null;
    if (again || !next || !Array.isArray(next.lights) || !next.settings) continue;
    const now = JSON.stringify(next);
    if (now !== key) { key = now; state = next; }
    for (const fn of watchers) fn(state);
  } while (again);
}

/** Reads the open model's lights, cameras and scene settings again; calls that meet share one answer newer than all of them. */
export function refreshScene(): Promise<void> {
  if (asking) { again = true; return asking; }
  asking = ask().catch(() => undefined).finally(() => { asking = null; });
  return asking;
}

/** Resolves when no answer is on its way, so a picture is drawn with the scene as the engine has it. */
export function sceneSettled(): Promise<void> {
  return asking ?? Promise.resolve();
}

live.on('scene', () => { void refreshScene(); });
live.onState((s) => { if (s === 'open') void refreshScene(); });
whenSceneLights((lights) => { onScene((s) => lights.set(s)); });
