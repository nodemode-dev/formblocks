import '../../styles/materials.css';
import { mobile } from '../android';
import { commands } from '../commands';
import { MT } from '../material-strings';
import { onShellMounted } from '../shell';
import { S } from '../strings';
import { onWorkspace, showSide } from '../workspaces';
import { openMaker } from './maker';
import { MaterialPanel, type Target } from './panel';

const HERE = ['build', 'scene', 'animate'];
let panel: MaterialPanel | null = null;

export const materialsOpen = (): boolean => panel?.open ?? false;

export function openMaterials(target: Target = 'parts'): void {
  if (!panel) return;
  document.dispatchEvent(new CustomEvent('fb-hud-panel', { detail: 'materials' }));
  showSide('');
  panel.show(target);
}

onShellMounted(({ hosts }) => {
  const made = new MaterialPanel();
  panel = made;
  hosts.hud.append(made.node);
  document.addEventListener('fb-hud-panel', (e) => { if ((e as CustomEvent<string>).detail !== 'materials') made.hide(); });
  onWorkspace((id) => { if (!HERE.includes(id)) made.hide(); });
});

commands.add(
  { id: 'edit.materials', title: MT.cmd.panel.title, summary: MT.cmd.panel.summary, group: S.group.edit, icon: 'material', run: () => { if (materialsOpen()) panel?.hide(); else openMaterials(); } },
  { id: 'edit.materialMaker', title: MT.cmd.maker.title, summary: MT.cmd.maker.summary, group: S.group.edit, icon: 'material', enabled: () => !mobile(), run: openMaker },
);
