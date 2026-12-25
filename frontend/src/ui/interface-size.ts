import { commands } from './commands';
import { notice } from './notice';
import { S, fill } from './strings';
import { syncScale, zoomIn, zoomOut, zoomReset } from './ui-scale';

const T = S.uiScale;
const said = (scale: number): void => notice(fill(T.now, { n: Math.round(scale * 100) }), 'info');

commands.add(
  { id: 'view.uiZoomIn', title: T.zoomIn.title, summary: T.zoomIn.summary, icon: 'interfaceSize', group: S.group.view, run: () => { void zoomIn().then(said); } },
  { id: 'view.uiZoomOut', title: T.zoomOut.title, summary: T.zoomOut.summary, icon: 'interfaceSize', group: S.group.view, run: () => { void zoomOut().then(said); } },
  { id: 'view.uiActualSize', title: T.reset.title, summary: T.reset.summary, icon: 'interfaceSize', group: S.group.view, run: () => { void zoomReset().then(said); } },
);

void syncScale();
