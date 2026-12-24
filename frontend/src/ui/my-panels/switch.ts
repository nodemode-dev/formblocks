import { commands } from '../commands';
import { el, q, setAttr, setHidden, setText, setTitle } from '../dom';
import { icon } from '../icons';
import { openRowMenu, rule, type RowAction } from '../row-menu';
import { onShellMounted } from '../shell';
import { fill } from '../strings';
import { WORKSPACE_ICONS } from '../workspaces';
import { chooseSpace, onSpaces, openSpace, savedSpaces, spaceChanged, updateSpace } from './spaces';
import { MP } from './strings';

const T = MP.spaces;
const GAP = 6;

const own = (id: string): RowAction[] => {
  const c = commands.get(id);
  return c ? [{ id, label: c.title, icon: c.icon, keys: c.keys, hint: c.summary, enabled: commands.enabled(c), run: () => { commands.run(id); } }] : [];
};

function rows(): RowAction[] {
  const now = openSpace();
  const all = savedSpaces().map((s): RowAction => ({ id: `mine:${s.id}`, label: s.name, icon: s.id === now?.id ? 'check' : WORKSPACE_ICONS[s.base], hint: T.show, on: s.id === now?.id, run: () => chooseSpace(s.id) }));
  return [
    ...all,
    ...(all.length ? [rule('keep')] : []),
    ...(now ? [{ id: 'update', label: fill(T.updateNamed, { name: now.name }), icon: 'save', hint: T.update.summary, enabled: spaceChanged(), run: updateSpace }] : []),
    ...own('workspace.saveAs'),
    rule('more'),
    ...own('panel.new'),
    ...own('view.shows'),
    ...own('view.arrange'),
    ...own('workspace.customise'),
  ];
}

onShellMounted(({ hosts }) => {
  const buttons = Array.from(hosts.root.querySelectorAll<HTMLElement>('.ui-wsw')).map((bar) => {
    const b = el<HTMLButtonElement>(`<button class="ui-wsw-btn mp-wsw" type="button" aria-haspopup="menu"><span class="mp-wsw-name" data-no-i18n hidden></span>${icon('chevronDown')}</button>`);
    b.addEventListener('click', () => {
      const r = b.getBoundingClientRect();
      const low = r.top > window.innerHeight / 2;
      openRowMenu(rows(), { x: r.right, y: low ? r.top - GAP : r.bottom + GAP, above: low, end: true }, b, T.menu);
    });
    bar.append(b);
    return [bar, b] as const;
  });
  const paint = (): void => {
    const now = openSpace();
    const words = now ? `${T.menu}: ${now.name}` : T.menu;
    for (const [bar, b] of buttons) {
      setAttr(bar, 'data-mine', now ? 'on' : 'off');
      setText(q(b, '.mp-wsw-name'), now?.name ?? '');
      setHidden(q(b, '.mp-wsw-name'), !now);
      b.classList.toggle('is-on', !!now);
      setTitle(b, words);
      setAttr(b, 'aria-label', words);
    }
  };
  onSpaces(paint);
  paint();
});
