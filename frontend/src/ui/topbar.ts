import { onShellMounted } from './shell';
import { LOOK_EVENT } from './app-look';
import { CommandPalette } from './command-palette';
import { commands, keyLabel } from './commands';
import { docStore } from './doc-store';
import { handlesOn, onHandles } from '../view/move-hub';
import { el, q, setAttr, setClass, setDisabled, setHidden, setHtml, setTitle } from './dom';
import { icon } from './icons';
import { hideToolOn, onHideTool } from './hide-tool';
import { buildOpen } from './build-panel';
import { onPlayOpen, playOpen } from './play-bar';
import { joining } from './join-tool';
import { onNotice } from './notice';
import { cancelPick, holding, pivotTool } from './placing';
import { openRowMenu, type RowAction } from './row-menu';
import { redo, undo } from './run';
import { P } from './panel-strings';
import { S, fill } from './strings';
import { isLight } from './theme-list';
import { currentTheme, onTheme, type Theme } from './themes';

let palette: CommandPalette | null = null;
const T = { ...S.top, tools: P.tools.label, toolsHint: P.tools.hint, toolOn: P.tools.on, pickNow: P.tools.pickNow };

commands.add(
  {
    id: 'palette.open',
    title: T.palette.title,
    summary: T.palette.summary,
    icon: 'search',
    group: S.group.window,
    keys: 'Mod+K',
    run: () => { palette ??= new CommandPalette(); palette.show(); },
  },
  {
    id: 'edit.undo',
    title: T.undo.title,
    summary: T.undo.summary,
    icon: 'undo',
    group: S.group.edit,
    keys: 'Mod+Z',
    enabled: () => holding() || docStore.state.undo !== null,
    run: () => { if (holding()) cancelPick(); else void undo(); },
  },
  {
    id: 'edit.redo',
    title: T.redo.title,
    summary: T.redo.summary,
    icon: 'redo',
    group: S.group.edit,
    keys: 'Mod+Shift+Z',
    also: ['Mod+Y'],
    enabled: () => docStore.state.redo !== null,
    run: () => { void redo(); },
  },
);

function button(id: string): HTMLButtonElement {
  const c = commands.get(id);
  const title = c ? [c.title, keyLabel(c.keys)].filter(Boolean).join(' · ') : id;
  const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" data-cmd="${id}">${icon(c?.icon ?? 'info')}</button>`);
  b.title = title;
  b.setAttribute('aria-label', c?.title ?? id);
  return b;
}

interface Tool { id: string; icon: string; on?: () => boolean; end?: string }

const E = S.edit;
const STARTS = new Map<string, string>([[E.stamping, 'edit.stamp'], [E.brushing, 'colours.brush'], [E.sampling, 'colours.sampler']]);
let waiting = '';
let pickMode = 'one';

const TOOLS: Tool[] = [
  { id: 'edit.stamp', icon: 'stamp', on: () => waiting === 'edit.stamp', end: 'edit.selectTool' },
  { id: 'colours.brush', icon: 'brush', on: () => waiting === 'colours.brush', end: 'edit.selectTool' },
  { id: 'colours.sampler', icon: 'sampler', on: () => waiting === 'colours.sampler', end: 'edit.selectTool' },
  { id: 'edit.handles', icon: 'handles', on: handlesOn },
  { id: 'edit.pivotTool', icon: 'pivot', on: pivotTool },
  { id: 'edit.joinTool', icon: 'join', on: joining },
  { id: 'build.panel', icon: 'build', on: buildOpen },
  { id: 'view.playBuild', icon: 'playBuild', on: playOpen },
  { id: 'file.manual', icon: 'book' },
  { id: 'edit.hideTool', icon: 'eyeOff', on: hideToolOn },
  { id: 'select.pickMode', icon: 'pick' },
];

onNotice((n) => {
  const tool = STARTS.get(n.text);
  if (tool) {
    if (!n.over) waiting = tool;
    else if (waiting === tool) waiting = '';
    return;
  }
  if (n.over) return;
  for (const [mode, words] of Object.entries(E.pickModes)) if (n.text === fill(E.pickModeNow, { mode: words })) pickMode = mode;
});

const toolTitle = (t: Tool): string => {
  const c = commands.get(t.id);
  if (!c) return t.id;
  const keys = keyLabel(c.keys);
  if (t.id === 'select.pickMode') return fill(T.pickNow, { title: c.title, mode: E.pickModes[pickMode] ?? pickMode, keys });
  return t.on?.() ? fill(T.toolOn, { title: c.title, keys }) : [c.title, keys].filter(Boolean).join(' · ');
};

function useTool(t: Tool): void {
  if (t.end && t.on?.()) commands.run(t.end);
  else commands.run(t.id);
}

function toolRow(fill_: HTMLElement): void {
  const row = el(`<div class="ui-tool-row" role="toolbar" aria-label="${T.tools}"></div>`);
  const fold = el<HTMLButtonElement>(`<button class="ui-icon-btn ui-tool-fold" type="button" aria-haspopup="menu" aria-label="${T.tools}" title="${T.toolsHint}">${icon('tools')}</button>`);
  const buttons = TOOLS.map((t) => {
    const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" data-tool="${t.id}">${icon(t.icon)}</button>`);
    b.setAttribute('aria-label', commands.get(t.id)?.title ?? t.id);
    b.addEventListener('click', () => { useTool(t); later(); });
    return b;
  });
  row.append(...buttons);
  fill_.append(row, fold);
  fill_.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLButtonElement) e.stopPropagation();
  });
  const paint = (): void => {
    TOOLS.forEach((t, i) => {
      const b = buttons[i];
      if (!b) return;
      setTitle(b, toolTitle(t));
      if (t.on) {
        const on = t.on();
        setClass(b, 'is-on', on);
        setAttr(b, 'aria-pressed', String(on));
      } else if (t.id === 'select.pickMode') {
        setClass(b, 'is-on', pickMode !== 'one');
        setAttr(b, 'aria-description', E.pickModes[pickMode] ?? pickMode);
      }
    });
  };
  let queued = false;
  function later(): void {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; paint(); });
  }
  const css = getComputedStyle(document.documentElement);
  const px = (name: string): number => parseFloat(css.getPropertyValue(name)) || 0;
  const natural = (): number => buttons.length * px('--ctl-md') + Math.max(0, buttons.length - 1) * px('--space-1');
  const place = (): void => {
    const folded = fill_.clientWidth < natural();
    setHidden(row, folded);
    setHidden(fold, !folded);
  };
  new ResizeObserver(place).observe(fill_);
  document.addEventListener(LOOK_EVENT, place);
  place();
  fold.addEventListener('click', () => {
    const r = fold.getBoundingClientRect();
    const list: RowAction[] = TOOLS.map((t) => ({
      id: t.id,
      label: commands.get(t.id)?.title ?? t.id,
      icon: t.icon,
      keys: commands.get(t.id)?.keys,
      hint: toolTitle(t),
      on: t.on ? t.on() : t.id === 'select.pickMode' && pickMode !== 'one',
      run: () => { useTool(t); later(); },
    }));
    openRowMenu(list, { x: r.left, y: r.bottom }, fold, T.tools);
  });
  onNotice(later);
  commands.onKeys(later);
  onHandles(later);
  onHideTool(later);
  onPlayOpen(later);
  docStore.onChange(later);
  for (const type of ['keyup', 'pointerup'] as const) document.addEventListener(type, later, true);
  paint();
}

onShellMounted(({ hosts }) => {
  toolRow(q(hosts.topbar, '.ui-topbar-fill'));
  const theme = button('theme.toggle');
  theme.dataset.part = 'theme';
  const undoBtn = button('edit.undo');
  const redoBtn = button('edit.redo');
  hosts.tools.append(undoBtn, redoBtn, el('<span class="ui-topbar-gap"></span>'), button('palette.open'), theme);
  const paint = (t: Theme): void => {
    setHtml(theme, icon(isLight(t) ? 'moon' : 'sun'), isLight(t) ? 'moon' : 'sun');
    setTitle(theme, isLight(t) ? T.toDark : T.toLight);
  };
  paint(currentTheme());
  onTheme(paint);
  const paintHistory = (): void => {
    const s = docStore.state;
    setDisabled(undoBtn, s.undo === null);
    setDisabled(redoBtn, s.redo === null);
    const keyed = (text: string, id: string): string => [text, keyLabel(commands.get(id)?.keys)].filter(Boolean).join(' · ');
    setTitle(undoBtn, keyed(s.undo ? fill(T.undoWhat, { what: s.undo }) : T.nothingToUndo, 'edit.undo'));
    setTitle(redoBtn, keyed(s.redo ? fill(T.redoWhat, { what: s.redo }) : T.nothingToRedo, 'edit.redo'));
  };
  docStore.onChange(paintHistory);
  commands.onKeys(paintHistory);
  paintHistory();
});
