import { appContext, type ShellHosts } from '../shell';
import { S } from '../strings';
import { addSpec, carryOver, type PanelSpec } from './state';

type Boxed = 'panel' | 'colours' | 'details' | 'model' | 'steps' | 'partslist' | 'info';

const box = (pick: Boxed) => (host: HTMLElement): void => {
  const hosts = appContext()?.hosts as ShellHosts;
  host.append(pick === 'panel' || pick === 'colours' || pick === 'details' ? hosts[pick] : hosts.tabPanes[pick === 'partslist' ? 'parts' : pick]);
};

const tab = (id: 'model' | 'steps' | 'partslist' | 'info', title: string, icon: string, order: number): PanelSpec =>
  ({ id, title, icon, home: { workspace: 'build', side: 'right', order, group: 'tabs' }, least: '--tabs-min', grows: true, eager: true, mount: box(id) });

export function addBuildPanels({ summaries }: ShellHosts): void {
  addSpec({ id: 'parts', title: S.tabs.parts, icon: 'brick', home: { workspace: 'build', side: 'left', order: 10 }, least: '--parts-min', grows: true, eager: true, mount: box('panel') });
  addSpec({ id: 'colours', title: S.column.colours, icon: 'palette', home: { workspace: 'build', side: 'right', order: 10 }, least: '--colours-min', first: '--colours-h', most: '--colours-max', step: '--swatch-step', eager: true, summary: summaries.colours, mount: box('colours') });
  addSpec(tab('model', S.tabs.model, 'nested', 20));
  addSpec(tab('steps', S.tabs.steps, 'stepBreak', 21));
  addSpec(tab('partslist', S.partsList.label, 'partsList', 22));
  addSpec(tab('info', S.tabs.info, 'info', 23));
  addSpec({ id: 'details', title: S.column.details, icon: 'details', home: { workspace: 'build', side: 'right', order: 30 }, least: '--details-min', first: '--details-h', most: '--details-max', step: '--details-row-h', eager: true, summary: summaries.details, mount: box('details') });
  carryOver();
}
