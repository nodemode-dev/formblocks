import '../../styles/paths.css';
import { animateHosts, onPathChosen } from '../animate';
import { commands } from '../commands';
import { showPanel } from '../dock-panels';
import { docStore } from '../doc-store';
import { CP } from '../path-strings';
import { onShellMounted } from '../shell';
import { S } from '../strings';
import { isField } from '../typing';
import { onFirstShow, openDrawer, openWorkspace, sidesAreDrawers, workspace } from '../workspaces';
import { mountBar } from './bar';
import { buildPanel } from './panel';
import { addPoint, onPaths, openPath, paths, record, removePoint, setLooking, startPaths, stepBack } from './store';

const PANEL = 'animate.paths';

onFirstShow('animate', () => { buildPanel(animateHosts().paths); startPaths(); });

const here = (run: () => void) => (): void => {
  if (workspace() !== 'animate') { openWorkspace('animate'); showPanel(PANEL); }
  run();
};
commands.add(
  { id: 'path.addPoint', ...CP.add, icon: 'keyAdd', group: S.group.view, keys: 'Shift+K', run: here(addPoint) },
  { id: 'path.record', ...CP.record, icon: 'record', group: S.group.view, run: here(() => { void record(); }) },
  { id: 'path.look', ...CP.look, icon: 'lookThrough', group: S.group.view, enabled: () => paths.open !== null, checked: () => paths.looking, run: () => setLooking(!paths.looking) },
);

/** A move chosen on the timeline shows the path it flies, and takes it away again when another is chosen. */
let shownFor = '';
onPathChosen((id) => {
  if (id) { shownFor = paths.open?.id === id ? '' : id; openPath(id); }
  else { if (shownFor && paths.open?.id === shownFor && paths.index < 0) openPath(null); shownFor = ''; }
});

/** Delete belongs to what was picked last: a point of the path or a part of the model. */
let lastPart = false;
let held = '';
docStore.onChange(() => {
  const now = docStore.state.selection.join();
  if (now === held) return;
  held = now;
  lastPart = now !== '';
});
onPaths((what) => { if (what === 'pick') lastPart = false; });

onShellMounted(({ hosts }) => {
  mountBar(hosts);
  document.addEventListener('keydown', (e) => {
    if (workspace() !== 'animate' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isField(e.target)) return;
    if ((e.target as Element | null)?.closest?.('[role="dialog"], [role="menu"], dialog, .ui-pp-list')) return;
    if (e.key === 'Escape' && openDrawer() !== '' && sidesAreDrawers()) return;
    const gone = (e.key === 'Delete' || e.key === 'Backspace') && paths.index >= 0 && !lastPart;
    if (gone) removePoint();
    else if (e.key !== 'Escape' || !stepBack()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
});
