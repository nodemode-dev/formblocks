import type { Placement } from '../../io/api';
import type { SurfaceSpec } from '../../view/surface';
import { surfacePort } from '../../view/surface-hub';
import { docStore } from '../doc-store';
import { runCommand } from '../run';

export const chosenParts = (): Placement[] => docStore.state.selection.map((id) => docStore.placements.get(id)).filter((p): p is Placement => !!p);

/** The material all the chosen parts share; null when they have none, undefined when they differ. */
export function sharedMaterial(list = chosenParts()): SurfaceSpec | null | undefined {
  const first = list[0]?.material ?? null;
  const same = JSON.stringify(first);
  return list.every((p) => JSON.stringify(p.material ?? null) === same) ? first : undefined;
}

/** Puts a material on the chosen parts once its picture is here, so no part is seen without. */
export async function putMaterial(id: string): Promise<boolean> {
  const ids = docStore.state.selection.slice();
  if (!ids.length) return false;
  await surfacePort()?.load(id);
  return runCommand('material.put', { ids, material: id });
}
