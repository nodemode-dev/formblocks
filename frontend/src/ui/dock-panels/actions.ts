import { onShellMounted } from '../shell';
import { groupOf, placeOf, type PanelGroup } from './layout';
import { activeTab, change, goHome, shownTabs, spaceOf } from './state';
import { flyNow, foldOf, markOpened, setFly, type Box } from './view';

export const groupAt = (node: Element | null): string => node?.closest<HTMLElement>('.dp-group')?.dataset.group ?? '';

export function findGroup(id: string): PanelGroup | undefined {
  const s = spaceOf();
  return [...s.left.groups, ...s.right.groups, ...s.bottom.groups, ...s.floats].find((g) => g.id === id);
}

export function toggleFold(id: string): void {
  const g = findGroup(id);
  if (!g) return;
  if (flyNow()?.group === id) { setFly(null, true); return; }
  if (foldOf(g) !== 'open') markOpened(id);
  const shut = foldOf(g) === 'open';
  change((s) => { const own = groupOf(s, g.tabs[0] as string); if (own) own.closed = shut; });
}

export function selectTab(panel: string): void {
  const g = groupOf(spaceOf(), panel);
  if (!g) return;
  if (foldOf(g) !== 'open') markOpened(g.id);
  change((s) => {
    const own = groupOf(s, panel) as PanelGroup;
    own.on = panel;
    own.closed = false;
  });
}

export function setIcons(side: Box['side'], on: boolean): void {
  setFly(null);
  change((s) => { s[side].icons = on; });
}

export function dropFloat(id: string): void {
  const g = findGroup(id);
  if (!g) return;
  change((s) => { for (const t of [...g.tabs]) goHome(s, t); });
}

onShellMounted(({ hosts }) => {
  hosts.root.addEventListener('click', (e) => {
    const at = e.target as HTMLElement;
    const act = at.closest<HTMLElement>('.dp-box [data-act], .dp-floats [data-act]')?.dataset.act;
    const id = groupAt(at);
    if (act === 'fold') { toggleFold(id); return; }
    if (act === 'icons') { const side = placeOf(spaceOf(), id); if (side && side !== 'float') setIcons(side, true); return; }
    if (act === 'full') { const side = at.closest<HTMLElement>('.dp-box')?.dataset.side as Box['side']; setIcons(side, false); return; }
    if (act === 'dock') { dropFloat(id); return; }
    const tab = at.closest<HTMLElement>('.dp-tab')?.dataset.panel;
    if (tab) {
      const g = findGroup(id);
      if (g && shownTabs(spaceOf(), g).length > 1) selectTab(tab); else toggleFold(id);
      return;
    }
    const icon = at.closest<HTMLElement>('.dp-icon');
    if (icon) {
      const side = icon.closest<HTMLElement>('.dp-box')?.dataset.side as Box['side'];
      const group = icon.dataset.group as string;
      const panel = icon.dataset.panel as string;
      const g = findGroup(group);
      if (!g) return;
      if (flyNow()?.group === group && activeTab(spaceOf(), g) === panel) { setFly(null, true); return; }
      if (g.tabs.length > 1) change((s) => { const own = groupOf(s, panel); if (own) own.on = panel; });
      setFly({ side, group });
    }
  });
});
