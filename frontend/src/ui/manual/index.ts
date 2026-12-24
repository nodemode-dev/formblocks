import '../../styles/manual-studio.css';
import { commands, type WindowCommand } from '../commands';
import { anyDialogOpen } from '../dialogs';
import { el, q, setAttr, setHidden, store, stored } from '../dom';
import { ManualLayoutPanel } from '../manual-layout';
import { MN } from '../manual-strings';
import { roving, settleRoving } from '../roving';
import { onShellMounted } from '../shell';
import { S } from '../strings';
import { nameSide, onFirstShow, onWorkspace, openWorkspace, workspace } from '../workspaces';
import { contextBar, pageBar } from './bar';
import { book } from './book';
import { lookPanel } from './panel';
import { Stage } from './stage';
import { pageThumbs } from './thumbs';

const TAB = 'formblocks.manualTab';

function pagesPanel(): HTMLElement {
  const box = el(`<div class="ui-mn-left"><div class="ui-mn-tabs" role="tablist"><button class="ui-tab" type="button" role="tab" data-t="pages">${MN.pages}</button><button class="ui-tab" type="button" role="tab" data-t="steps">${MN.steps}</button></div><div class="ui-mn-pane" role="tabpanel" data-t="pages"></div><div class="ui-mn-pane" role="tabpanel" data-t="steps"></div></div>`);
  const tabs = Array.from(box.querySelectorAll<HTMLElement>('.ui-tab'));
  const panes = Array.from(box.querySelectorAll<HTMLElement>('.ui-mn-pane'));
  const layout = new ManualLayoutPanel((step) => book.goStep(step));
  q(box, '.ui-mn-pane[data-t="pages"]').append(pageThumbs());
  q(box, '.ui-mn-pane[data-t="steps"]').append(layout.root);
  let now = stored(TAB) === 'steps' ? 'steps' : 'pages';
  const paint = (): void => {
    for (const t of tabs) setAttr(t, 'aria-selected', String(t.dataset.t === now));
    for (const p of panes) setHidden(p, p.dataset.t !== now);
    settleRoving(tabs, tabs.find((t) => t.dataset.t === now));
    if (now === 'steps' && workspace() === 'manual') layout.attach();
    else layout.detach();
  };
  const choose = (t: HTMLElement): void => {
    now = t.dataset.t ?? 'pages';
    store(TAB, now);
    paint();
  };
  const bar = q(box, '.ui-mn-tabs');
  bar.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('.ui-tab');
    if (t) choose(t);
  });
  roving(bar, () => tabs, choose, false);
  onWorkspace(paint);
  paint();
  return box;
}

function keys(e: KeyboardEvent, stage: Stage): void {
  if (workspace() !== 'manual' || e.defaultPrevented || anyDialogOpen() || e.altKey) return;
  const t = e.target;
  if (t instanceof HTMLElement && (t.isContentEditable || t.matches('input, select, textarea, [role="menuitem"], [role="separator"]'))) return;
  if (e.ctrlKey || e.metaKey) return;
  const by = { ArrowLeft: -1, ArrowUp: -1, PageUp: -1, ArrowRight: 1, ArrowDown: 1, PageDown: 1 }[e.key];
  const turning = e.key.startsWith('Page') || !(t instanceof Element) || t === document.body || !!t.closest('.ui-ws-centre, .ui-ws-bottom');
  if (by && turning) book.go(book.current + by);
  else if (e.key === 'Home' && turning) book.go(1);
  else if (e.key === 'End' && turning) book.go(book.outline.length);
  else if (e.key === '+' || e.key === '=') stage.step(1);
  else if (e.key === '-') stage.step(-1);
  else if (e.key === '0') stage.setZoom(0);
  else return;
  e.preventDefault();
  e.stopPropagation();
}

onShellMounted(() => {
  nameSide('manual', 'left', MN.pages, 'book');
  nameSide('manual', 'right', MN.panel, 'palette');
  onFirstShow('manual', ({ left, right, bottom, centre }) => {
    const stage = new Stage();
    const middle = el('<div class="ui-mn-centre"></div>');
    middle.append(contextBar(), stage.node);
    centre.append(middle);
    left.append(pagesPanel());
    right.append(lookPanel());
    bottom.append(pageBar(stage));
    document.addEventListener('keydown', (e) => keys(e, stage));
    book.start();
  });
});

const T = S.manual;
const cmd: WindowCommand = { id: 'file.manual', title: T.cmd.title, summary: T.cmd.summary, icon: 'book', group: S.group.file, keys: 'Mod+Shift+M', run: () => openWorkspace('manual') };
commands.add(cmd);
