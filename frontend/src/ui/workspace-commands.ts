import { commands } from './commands';
import { S } from './strings';
import { W } from './workspace-strings';

export type WorkspaceId = 'build' | 'scene' | 'animate' | 'manual';

export const WORKSPACES: WorkspaceId[] = ['build', 'scene', 'animate', 'manual'];
export const WORKSPACE_ICONS: Record<WorkspaceId, string> = { build: 'wsBuild', scene: 'wsScene', animate: 'wsAnimate', manual: 'wsManual' };

let show: (id: WorkspaceId) => void = () => undefined;
let shown: () => WorkspaceId = () => 'build';

export function bindWorkspaces(open: typeof show, now: typeof shown): void {
  show = open;
  shown = now;
}

commands.add(...WORKSPACES.map((id, i) => ({
  id: `workspace.${id}`,
  title: W.cmd[id].title,
  summary: W.cmd[id].summary,
  icon: WORKSPACE_ICONS[id],
  group: S.group.view,
  keys: `Mod+${i + 1}`,
  checked: () => shown() === id,
  run: () => show(id),
})));
