import { onShellMounted } from './shell';
import { CommandPalette } from './command-palette';
import { commands, keyLabel } from './commands';
import { docStore } from './doc-store';
import { el, setDisabled, setHtml, setTitle } from './dom';
import { icon } from './icons';
import { cancelPick, holding } from './placing';
import { redo, undo } from './run';
import { shareButton } from './share';
import { S, fill } from './strings';
import { isLight } from './theme-list';
import { currentTheme, onTheme, type Theme } from './themes';

let palette: CommandPalette | null = null;
const T = S.top;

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

onShellMounted(({ hosts }) => {
  const theme = button('theme.toggle');
  theme.dataset.part = 'theme';
  const undoBtn = button('edit.undo');
  const redoBtn = button('edit.redo');
  hosts.fileTools.append(el('<span class="ui-top-rule"></span>'), undoBtn, redoBtn);
  hosts.tools.before(shareButton());
  hosts.tools.append(button('palette.open'), theme);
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
