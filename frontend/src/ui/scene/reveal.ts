import { panelVisible, showPanel } from '../dock-panels';
import { openDrawer, sidesAreDrawers, workspace } from '../workspaces';

/** Brings the list of lights or of cameras to the front when the other one of the two is being looked at. */
export function reveal(what: 'light' | 'camera'): void {
  if (workspace() !== 'scene' || (sidesAreDrawers() && !openDrawer())) return;
  const [own, other] = what === 'light' ? ['scene.lights', 'scene.cameras'] as const : ['scene.cameras', 'scene.lights'] as const;
  if (!panelVisible(own) && panelVisible(other)) showPanel(own);
}
