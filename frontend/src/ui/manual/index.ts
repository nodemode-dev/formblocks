import '../../styles/manual-studio.css';
import { commands, type WindowCommand } from '../commands';
import { anyDialogOpen } from '../dialogs';
import { onPanels, panelVisible, registerPanel } from '../dock-panels';
import { el } from '../dom';
import { ManualLayoutPanel } from '../manual-layout';
import { MN } from '../manual-strings';
import { onShellMounted } from '../shell';
import { S } from '../strings';
import { onFirstShow, openWorkspace, workspace } from '../workspaces';
import { contextBar, pageBar } from './bar';
import { book } from './book';
import { lookPanel } from './panel';
import { Stage } from './stage';
import { pageThumbs } from './thumbs';

const STEPS = 'manual.steps';

registerPanel({ id: 'manual.pages', title: MN.pages, icon: 'page', home: { workspace: 'manual', side: 'left', order: 10, group: 'pages' }, least: 160, grows: true, mount: (host) => { host.append(pageThumbs()); } });
registerPanel({
  id: STEPS, title: MN.steps, icon: 'stepBreak', home: { workspace: 'manual', side: 'left', order: 20, group: 'pages' }, least: 200, grows: true,
  mount: (host) => {
    const layout = new ManualLayoutPanel((step) => book.goStep(step));
    host.append(layout.root);
    const follow = (): void => { if (panelVisible(STEPS)) layout.attach(); else layout.detach(); };
    onPanels(follow);
    layout.attach();
  },
});
registerPanel({ id: 'manual.look', title: MN.panel, icon: 'wsManual', home: { workspace: 'manual', side: 'right', order: 10 }, least: 200, grows: true, mount: (host) => { host.append(lookPanel()); } });

function keys(e: KeyboardEvent, stage: Stage): void {
  if (workspace() !== 'manual' || e.defaultPrevented || anyDialogOpen() || e.altKey || e.ctrlKey || e.metaKey) return;
  const t = e.target;
  if (t instanceof HTMLElement && (t.isContentEditable || t.matches('input, select, textarea, [role="menuitem"], [role="separator"]'))) return;
  const by = { ArrowLeft: -1, ArrowUp: -1, PageUp: -1, ArrowRight: 1, ArrowDown: 1, PageDown: 1 }[e.key];
  const turning = e.key.startsWith('Page') || !(t instanceof Element) || t === document.body || !!t.closest('.ui-ws-centre, .ui-ws-bottom');
  if (by && turning) book.go(book.current + by);
  else if (e.key === 'Home' && turning) book.go(1);
  else if (e.key === 'End' && turning) book.go(book.outline.length);
  else if (e.key === 'Escape' && book.arm) book.setArm(null);
  else if (e.key === 'Escape' && book.chosen && turning) book.choose(null);
  else if (e.key === '+' || e.key === '=') stage.step(1);
  else if (e.key === '-') stage.step(-1);
  else if (e.key === '0') stage.setZoom(0);
  else return;
  e.preventDefault();
  e.stopPropagation();
}

onShellMounted(() => {
  onFirstShow('manual', ({ bottom, centre }) => {
    const stage = new Stage();
    const middle = el('<div class="ui-mn-centre"></div>');
    middle.append(contextBar(), stage.node);
    centre.append(middle);
    bottom.append(pageBar(stage));
    document.addEventListener('keydown', (e) => keys(e, stage));
    book.start();
  });
});

const T = S.manual;
const cmd: WindowCommand = { id: 'file.manual', title: T.cmd.title, summary: T.cmd.summary, icon: 'book', group: S.group.file, keys: 'Mod+Shift+M', run: () => openWorkspace('manual') };
commands.add(cmd);
