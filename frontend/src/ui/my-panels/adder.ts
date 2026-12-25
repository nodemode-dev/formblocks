import { closeRowMenu, openRowMenu, rule, type RowAction } from '../row-menu';
import { onRail, putOnRail, takeOffRail } from '../tool-rail';
import { buttonFor, entryOf } from './entries';
import { addRows } from './panels';
import { MP } from './strings';

const HOSTS = '.ui-palette-row[data-entry], .ui-menu:not(.ui-row-menu) .ui-menu-item[data-key], .ui-topbar [data-cmd], .ui-strip [data-cmd], .ui-status [data-cmd]';

const runOf = (node: HTMLElement): string => node.dataset.entry ?? `window:${node.dataset.key ?? node.dataset.cmd ?? ''}`;

function rows(run: string, close: () => void): RowAction[] {
  const rail: RowAction = onRail(run)
    ? { id: 'rail', label: MP.add.offRail, icon: 'eyeOff', run: () => takeOffRail(run) }
    : { id: 'rail', label: MP.add.toRail, icon: 'tools', run: () => putOnRail(buttonFor(run)) };
  return [...addRows(run), rule('rail'), rail].map((r) => ({ ...r, run: () => { close(); r.run(); } }));
}

document.addEventListener('contextmenu', (e) => {
  const at = e.target as HTMLElement;
  if (!(at instanceof Element)) return;
  const typed = at.closest('.ui-palette-input') && e.button !== 2 ? at.closest('.ui-dialog')?.querySelector<HTMLElement>('.ui-palette-row.is-selected') : null;
  const node = typed ?? at.closest<HTMLElement>(HOSTS);
  if (!node) return;
  const run = runOf(node);
  const entry = entryOf(run);
  if (!entry || entry.reads) return;
  e.preventDefault();
  e.stopPropagation();
  const box = node.closest('.ui-dialog');
  const close = (): void => { closeRowMenu(false); box?.querySelector<HTMLElement>('[data-close]')?.click(); };
  const r = node.getBoundingClientRect();
  const mouse = !typed && (e.clientX || e.clientY);
  openRowMenu(rows(run, close), mouse ? { x: e.clientX, y: e.clientY } : { x: r.left + r.width / 2, y: r.bottom }, node, entry.title);
}, true);
