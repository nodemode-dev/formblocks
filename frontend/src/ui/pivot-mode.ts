import { commands } from './commands';
import { docStore } from './doc-store';
import { el, q, setHidden, setText } from './dom';
import { icon } from './icons';
import { notice, noticeOver } from './notice';
import { aimPivot, onPivotAiming, onPivotPlace, onPivotShown, pivotAiming, pivotKept } from './placing';
import { runFor } from './run';
import { onShellMounted } from './shell';
import { S, fill } from './strings';
import { TL } from './tool-strings';

const T = TL.pivot;
const OTHER_TOOLS = ['colours.sampler', 'edit.stamp', 'colours.brush', 'edit.joinTool', 'edit.hideTool'];

const chosen = (): string[] => docStore.state.selection;

async function reset(): Promise<void> {
  const ids = chosen();
  if (!ids.length) return;
  const answer = await runFor('part.pivot_reset', { ids });
  if (!answer) return;
  if ((answer.result as { reset?: string[] }).reset?.length) for (const fn of wentBack) fn();
  else notice(T.nothing, 'info');
}

const wentBack = new Set<() => void>();

for (const id of OTHER_TOOLS) {
  const c = commands.get(id);
  if (c) commands.add({ ...c, run: () => { aimPivot(false); c.run(); } });
}

commands.add(
  { id: 'edit.movePivot', title: T.tool.title, summary: T.tool.summary, group: S.group.edit, icon: 'pivotMove', keys: 'N', run: () => { const on = !pivotAiming(); commands.run('edit.selectTool'); aimPivot(on); } },
  { id: 'edit.pivotReset', title: S.edit.pivotReset.title, summary: S.edit.pivotReset.summary, group: S.group.edit, icon: 'pivot', keys: 'Shift+J', enabled: () => chosen().length > 0, run: () => { void reset(); } },
);

onShellMounted(({ hosts }) => {
  const sign = el(`<div class="ui-hud-tool" role="status" hidden>${icon('pivotMove')}<span class="ui-hud-tool-text"></span><button class="ui-btn ui-hud-tool-act" type="button">${S.edit.pivotReset.title}</button><button class="ui-icon-btn ui-hud-tool-stop" type="button" title="${T.stop}" aria-label="${T.stop}">${icon('close')}</button></div>`);
  hosts.hud.append(sign);
  const words = q(sign, '.ui-hud-tool-text');
  const back = q<HTMLButtonElement>(sign, '.ui-hud-tool-act');
  back.addEventListener('click', () => { void reset(); });
  q(sign, '.ui-hud-tool-stop').addEventListener('click', () => aimPivot(false));
  const paint = (): void => {
    setText(words, chosen().length ? T.sign : T.first);
  };
  const paintBack = (): void => {
    const none = !pivotKept();
    if (back.disabled !== none) back.disabled = none;
  };
  onPivotShown(paintBack);
  paintBack();
  let shown = '';
  docStore.onChange(() => {
    const now = chosen().join();
    if (now === shown) return;
    shown = now;
    paint();
  });
  wentBack.add(paint);
  onPivotPlace(([x = 0, y = 0, z = 0]) => setText(words, fill(T.at, { x, y, z })));
  onPivotAiming((on) => {
    paint();
    setHidden(sign, !on);
    if (on) noticeOver(T.nothing);
  });
});
