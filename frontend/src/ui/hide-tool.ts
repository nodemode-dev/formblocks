import { setHidePort } from '../view/click-hub';
import { commands } from './commands';
import { anyDialogOpen } from './dialogs';
import { el, setAttr, setHidden } from './dom';
import { icon } from './icons';
import { notice, noticeOver } from './notice';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { HS } from './hide-strings';
import { S } from './strings';

const T = HS.hideTool;
const OTHER_TOOLS = ['colours.sampler', 'edit.stamp', 'colours.brush', 'edit.pivotTool', 'edit.selectTool'];

let on = false;
const watchers = new Set<(on: boolean) => void>();

export const hideToolOn = (): boolean => on;

export function onHideTool(fn: (on: boolean) => void): void { watchers.add(fn); }

export function setHideTool(next: boolean): void {
  if (next === on) return;
  if (next) commands.run('edit.selectTool');
  on = next;
  for (const fn of watchers) fn(on);
  if (on) notice(T.started);
  else noticeOver(T.started);
}

setHidePort({
  active: () => on,
  hide(ids) {
    if (ids.length) void runCommand('part.hide', { ids });
  },
});

for (const id of OTHER_TOOLS) {
  const c = commands.get(id);
  if (c) commands.add({ ...c, run: () => { setHideTool(false); c.run(); } });
}

commands.add({ id: 'edit.hideTool', title: T.tool.title, summary: T.tool.summary, group: S.group.edit, icon: 'hidePart', keys: 'K', run: () => setHideTool(!on) });

const typingIn = (t: EventTarget | null): boolean => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

window.addEventListener('keydown', (e) => {
  if (!on || e.key !== 'Escape' || e.defaultPrevented || anyDialogOpen() || typingIn(e.target)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  setHideTool(false);
});

onShellMounted(({ hosts }) => {
  const sign = el(`<div class="ui-hud-tool" role="status" hidden>${icon('hidePart')}<span class="ui-hud-tool-text">${T.sign}</span><button class="ui-icon-btn ui-hud-tool-stop" type="button" title="${T.stop}" aria-label="${T.stop}">${icon('close')}</button></div>`);
  hosts.hud.append(sign);
  sign.querySelector('button')?.addEventListener('click', () => setHideTool(false));
  onHideTool((now) => {
    setHidden(sign, !now);
    setAttr(hosts.viewport, 'data-tool', now ? 'hide' : '');
  });
});
