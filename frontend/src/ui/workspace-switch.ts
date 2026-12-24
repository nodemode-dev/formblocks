import { live } from '../io/live';
import { commands, keyLabel } from './commands';
import { setAttr, setClass, setTitle } from './dom';
import { closeHome } from './home';
import { emptyState } from './panel-parts';
import { roving, settleRoving } from './roving';
import { onShellMounted } from './shell';
import { W } from './workspace-strings';
import { onOpenWorkspace, onWorkspace, openWorkspace, setPlaceholder, workspace, WORKSPACES, WORKSPACE_ICONS, type PanelWorkspace, type WorkspaceId } from './workspaces';

onOpenWorkspace(closeHome);

const FIRST_ACT: Record<PanelWorkspace, string> = { scene: 'view.displayPanel', animate: 'view.playBuild', manual: 'file.manual' };

setPlaceholder((id) => (hosts) => {
  const command = commands.get(FIRST_ACT[id]);
  hosts.centre.append(emptyState({
    icon: WORKSPACE_ICONS[id],
    text: W.empty[id],
    wide: id !== 'manual',
    action: { label: command?.title ?? W.names[id], icon: command?.icon, run: () => { commands.run(FIRST_ACT[id]); } },
  }));
});

onShellMounted(({ hosts }) => {
  const bars = Array.from(hosts.root.querySelectorAll<HTMLElement>('.ui-wsw'));
  const tabs = (bar: HTMLElement): HTMLElement[] => Array.from(bar.querySelectorAll<HTMLElement>('[data-ws]'));
  const paint = (): void => {
    for (const bar of bars) {
      const own = tabs(bar);
      for (const b of own) {
        const on = b.dataset.ws === workspace();
        setClass(b, 'is-on', on);
        setAttr(b, 'aria-selected', String(on));
      }
      settleRoving(own, own.find((b) => b.dataset.ws === workspace()));
    }
  };
  const name = (): void => {
    for (const bar of bars) for (const b of tabs(bar)) {
      const c = commands.get(`workspace.${b.dataset.ws}`);
      if (c) setTitle(b, [c.title, keyLabel(c.keys)].filter(Boolean).join(' · '));
    }
  };
  for (const bar of bars) {
    bar.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-ws]')?.dataset.ws as WorkspaceId | undefined;
      if (id) openWorkspace(id);
    });
    roving(bar, () => tabs(bar), (b) => openWorkspace(b.dataset.ws as WorkspaceId), false);
  }
  onWorkspace(paint);
  commands.onKeys(name);
  name();
  paint();
});

live.on('workspace', (m) => {
  const id = WORKSPACES.find((w) => w === m.name);
  if (id) openWorkspace(id);
});
