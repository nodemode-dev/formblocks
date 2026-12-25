import { catalogue } from './io/catalogue';
import { library } from './io/library';
import { live } from './io/live';
import { settings } from './io/settings';
import { comboOf, commands } from './ui/commands';
import { anyDialogOpen } from './ui/dialogs';
import { docStore } from './ui/doc-store';
import { revealApp } from './ui/dom';
import { tellFirstKeys } from './ui/prefs';
import { mountShell, runMountHooks } from './ui/shell';
import { S } from './ui/strings';
import { workspace } from './ui/workspaces';
import './ui/features';

export { appContext, onShellMounted, type AppContext, type ShellHosts } from './ui/shell';

function bindCommandButtons(root: HTMLElement): void {
  root.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-cmd]') : null;
    if (target?.dataset.cmd) commands.run(target.dataset.cmd);
  });
}

const TEXT_KEYS = /^Mod\+(Shift\+)?([ACXVZYI]|Backspace|Delete|Arrow\w+|Home|End)$/;
const ALWAYS = new Set(['edit.undo', 'edit.redo', 'edit.escape', 'parts.focus']);

function bindShortcuts(): void {
  window.addEventListener('keydown', (e) => {
    if (anyDialogOpen() || e.defaultPrevented || e.isComposing) return;
    const t = e.target;
    const typing = t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const combo = comboOf(e);
    const cmd = commands.forCombo(combo);
    if (!cmd || (typing && !combo.startsWith('Mod+'))) return;
    if (typing && (TEXT_KEYS.test(combo) || e.altKey)) return;
    if ((combo === 'Enter' || combo === 'Space') && t instanceof Element && t.closest('button, a[href], summary, [role="button"], [role="menuitem"], [role="option"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"]')) return;
    if (workspace() === 'manual' && cmd.group === S.group.edit && !ALWAYS.has(cmd.id)) return;
    if (commands.run(cmd.id)) e.preventDefault();
  });
}

function reveal(): void {
  const fonts = (document as Document & { fonts?: { ready: Promise<unknown> } }).fonts;
  const settled = fonts ? Promise.race([fonts.ready, new Promise((r) => setTimeout(r, 2500))]) : Promise.resolve();
  void settled.then(revealApp);
}

export function startApp(): void {
  const appHost = document.getElementById('app');
  if (!appHost) return;
  const context = mountShell(appHost);
  bindCommandButtons(context.hosts.root);
  bindShortcuts();
  runMountHooks(context);
  void catalogue.refresh();
  live.onState((s) => { if (s === 'open') { void catalogue.refresh(); tellFirstKeys(); } });
  docStore.start();
  settings.start();
  library.start();
  live.connect();
  reveal();
}
