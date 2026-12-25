import { commands } from '../commands';
import { hidePanel, lockPanels, onPanels, panelsHere, panelsLocked, showPanel } from '../dock-panels';
import { el, patchList, q, setHidden, setText } from '../dom';
import { FS } from '../favourites-strings';
import { icon } from '../icons';
import { panelList, toggleField, type Control } from '../panel-parts';
import { setRail } from '../tool-rail';
import { onWorkspace, WORKSPACE_ICONS } from '../workspaces';
import { exportSpaces } from './files';
import { changePanel, cleanName, dockId, editPanel, movePanelTo, removePanel } from './panels';
import { onShows } from './shows';
import { resetShows, showRows, showsNote } from './shows-card';
import { chooseSpace, moveSpace, onSpaces, openSpace, removeSpace, renameSpace, savedSpaces, spaceChanged } from './spaces';
import { mine, onMine } from './store';
import { MP } from './strings';

type RowFn = (words: string, label: string, note: string, control: HTMLElement) => HTMLElement;

const T = MP.prefs;

function buttonRow(ids: string[], leave: () => void): HTMLElement {
  const box = el('<div class="mp-pref-acts"></div>');
  for (const id of ids) {
    const c = commands.get(id);
    if (!c) continue;
    const b = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${icon(c.icon)}<span></span></button>`);
    b.dataset.run = id;
    setText(q(b, 'span:last-child'), c.title);
    b.title = c.summary;
    b.addEventListener('click', () => { if (id === 'panel.new') leave(); commands.run(id); });
    box.append(b);
  }
  return box;
}

const wide = (...nodes: HTMLElement[]): HTMLElement => {
  const n = el('<div class="ui-card-row mp-pref-wide"></div>');
  n.append(...nodes);
  return n;
};

export function workspacePage(rows: HTMLElement, row: RowFn, leave: () => void): { paint: () => void; reset: () => void } {
  const spaces = panelList({
    label: MP.spaces.title,
    onSelect: () => undefined,
    onOpen: (id) => { leave(); chooseSpace(id); },
    onRename: renameSpace,
    onMove: moveSpace,
    onRemove: removeSpace,
    actions: [
      { id: 'open', label: MP.spaces.show, icon: 'eye', always: true, run: (id) => { leave(); chooseSpace(id); } },
      { id: 'rename', label: MP.item.rename, icon: 'rename', always: true, run: (id) => spaces.rename(id) },
      { id: 'share', label: FS.exportButton, icon: 'share', always: true, run: (id) => { void exportSpaces(savedSpaces().find((s) => s.id === id)?.name); } },
      { id: 'delete', label: MP.spaces.remove, icon: 'delete', always: true, run: removeSpace },
    ],
  });
  const panels = panelList({
    label: T.mine.label,
    onSelect: () => undefined,
    onOpen: (id) => { leave(); editPanel(id); },
    onRename: (id, name) => { if (cleanName(name)) changePanel(id, { name: cleanName(name) }); },
    onMove: movePanelTo,
    onRemove: removePanel,
    actions: [
      { id: 'edit', label: MP.panel.edit, icon: 'rename', always: true, run: (id) => { leave(); editPanel(id); } },
      { id: 'delete', label: MP.panel.remove, icon: 'delete', always: true, run: removePanel },
    ],
  });
  const noSpaces = el(`<p class="ui-note">${MP.spaces.none}</p>`);
  const noPanels = el(`<p class="ui-note">${T.mine.none}</p>`);
  const spaceActs = buttonRow(['workspace.saveAs', 'workspace.update', 'workspaces.export', 'workspaces.import'], leave);

  const cell = (label: string, control: HTMLElement): HTMLElement => {
    const n = el('<div class="mp-pref-cell"><span></span></div>');
    setText(q(n, 'span'), label);
    n.append(control);
    return n;
  };
  const grid = el('<div class="mp-pref-grid"></div>');
  const fields = new Map<HTMLElement, Control<boolean>>();
  const lock = toggleField({ label: T.lock, value: panelsLocked(), onChange: lockPanels });

  const shows = showRows(cell);
  const showGrid = el('<div class="mp-pref-grid"></div>');
  showGrid.append(...shows.map((s) => s.node));
  const showRow = row('show hide view cube layout step strip status bar touch keys tool rail furniture canvas', MP.shows.title, showsNote(), wide(showGrid));

  const rail = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.open}</button>`);
  rail.addEventListener('click', () => { commands.run('view.railCustomise'); });

  rows.append(
    row('workspaces mine save rename delete export import arrangement layout', MP.spaces.title, MP.spaces.note, wide(noSpaces, spaces.node, spaceActs)),
    row('panels mine custom new buttons favourite parts colours note', T.mine.label, '', wide(noPanels, panels.node, buttonRow(['panel.new'], leave))),
    row('panels show hide window arrange', T.panels.label, T.panels.note, wide(grid)),
    row('lock panels layout', T.lock, T.lockNote, lock.node),
    row('tool rail tools customise side names order', T.rail.label, T.rail.note, rail),
    showRow,
  );

  const paint = (): void => {
    if (!rows.offsetParent) return;
    const all = savedSpaces();
    const now = openSpace();
    spaces.set(all.map((s) => ({ id: s.id, label: s.name, icon: WORKSPACE_ICONS[s.base], meta: s.id === now?.id && spaceChanged() ? MP.spaces.changed : '' })), now?.id ?? null);
    setHidden(noSpaces, all.length > 0);
    setHidden(spaces.node, !all.length);
    for (const b of spaceActs.querySelectorAll<HTMLButtonElement>('button')) { const c = commands.get(b.dataset.run ?? ''); if (c) b.disabled = !commands.enabled(c); }
    const own = mine('my_panels');
    panels.set(own.map((p) => ({ id: p.id, label: p.name, icon: p.icon })), panels.selected());
    setHidden(noPanels, own.length > 0);
    setHidden(panels.node, !own.length);
    patchList(grid, panelsHere(), {
      key: (p) => p.id,
      create: (p) => {
        const field = toggleField({ label: p.title, value: false, onChange: (on) => { if (on) showPanel(p.id); else hidePanel(p.id); } });
        const n = cell(p.title, field.node);
        fields.set(n, field);
        if (p.id.startsWith(dockId(''))) q(n, 'span').dataset.noI18n = '';
        return n;
      },
      update: (n, p) => {
        setText(q(n, 'span'), p.title);
        fields.get(n)?.set(!p.hidden);
      },
    });
    if (lock.value() !== panelsLocked()) lock.set(panelsLocked());
    for (const s of shows) s.paint();
    setText(q(showRow, '.ui-pref-note'), showsNote());
  };
  onMine(paint);
  onPanels(paint);
  onShows(paint);
  onSpaces(paint);
  onWorkspace(paint);
  return { paint, reset: () => { lockPanels(false); setRail(null); resetShows(); commands.run('view.layout_reset'); } };
}
