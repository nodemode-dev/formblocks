import '../styles/guide.css';
import { coarse } from '../view/touch-hub';
import { commands, keyLabel } from './commands';
import { Dialog } from './dialogs';
import { el, patchList, q, setHidden, setText } from './dom';
import { GD } from './guide-strings';
import { openPreferences } from './prefs';
import { S, fill } from './strings';

export interface KeyRow { id: string; name: string; key: string }
type Entry = string | [does: string, by: string];
interface Group { id: string; name: string; rows: Entry[] }

const T = GD.keys;
const G = T.groups;
const D = T.does;
const B = T.by;
const HOLD_MS = 420;
const alt = keyLabel('Alt+A').replace(/\+A$/, '');

const KEYS: Group[] = [
  { id: 'view', name: G.view, rows: [[D.orbit, B.rightDrag], [D.slide, B.middleDrag], [D.zoom, B.wheel], 'view.fit', 'view.fitSelection', 'view.iso', 'view.front', 'view.top', 'view.projection', 'view.xray'] },
  { id: 'place', name: G.place, rows: ['place.drop', 'edit.turn', 'edit.tip', 'edit.roll', 'edit.nudgeLeft', 'edit.nudgeRight', 'edit.nudgeIn', 'edit.nudgeOut', 'edit.nudgeUp', 'edit.nudgeDown', 'snap.toggle', 'grid.next', 'angle.next', 'edit.escape'] },
  { id: 'choose', name: G.choose, rows: [[D.several, B.dragEmpty], [D.add, B.addClick], [D.menu, B.rightClick], 'select.all', 'select.invert', 'select.pickMode', 'edit.hide', 'edit.showAll', 'edit.freeze', 'edit.unfreezeAll'] },
  { id: 'copy', name: G.copy, rows: [[D.move, B.dragPart], [D.copy, fill(B.copyDrag, { alt })], 'edit.duplicate', 'edit.copy', 'edit.paste', 'edit.delete', 'edit.undo', 'edit.redo'] },
  { id: 'tools', name: G.tools, rows: ['edit.selectTool', 'edit.handles', 'edit.pivotTool', 'edit.movePivot', 'edit.joinTool', 'edit.hingeTool', 'colours.brush', 'edit.stamp', 'colours.sampler', 'edit.hideTool', 'build.panel', 'flex.panel'] },
  { id: 'steps', name: G.steps, rows: ['step.break', 'step.prev', 'step.next', 'step.first', 'step.last', 'view.playBuild', 'file.manual'] },
  { id: 'files', name: G.files, rows: ['file.new', 'file.open', 'file.save', 'file.saveAs', 'file.picture', 'tabs.new', 'tabs.next'] },
  { id: 'window', name: G.window, rows: ['workspace.build', 'workspace.scene', 'workspace.animate', 'workspace.manual', 'parts.focus', 'palette.open', 'view.clear', 'help.here', 'help.keys', 'prefs.open'] },
];

const FINGERS: Group[] = [
  { id: 'g.choose', name: G.choose, rows: [[D.choose, B.tapPart], [D.move, B.dragPart], [D.several, B.dragEmpty], [D.selects, B.holdSelect]] },
  { id: 'g.view', name: G.view, rows: [[D.orbit, B.stick], [D.slide, B.twoFingers], [D.zoom, B.pinch], [D.side, B.cube]] },
  { id: 'g.place', name: G.place, rows: [[D.act, B.roundKeys]] },
];

function rowsOf(list: Entry[]): KeyRow[] {
  return list.flatMap((r): KeyRow[] => {
    if (typeof r !== 'string') return [{ id: r[0], name: r[0], key: r[1] }];
    const c = commands.get(r);
    const key = keyLabel(c?.keys);
    return c && key ? [{ id: r, name: c.title.replace(/\.\.\.$/, ''), key }] : [];
  });
}

export const keyRows = (ids: string[]): KeyRow[] => rowsOf(ids);
export const fingerRows = (): KeyRow[] => rowsOf(FINGERS.slice(0, 2).flatMap((g) => g.rows));
export const mouseRows = (): KeyRow[] => rowsOf([[D.orbit, B.rightDrag], [D.zoom, B.wheel]]);
export const byTouch = (): boolean => coarse();

export function paintRows(host: HTMLElement, rows: KeyRow[]): void {
  patchList(host, rows, {
    key: (r) => r.id,
    create: () => el('<div class="ui-keys-row"><dt></dt><dd><kbd class="ui-kbd"></kbd></dd></div>'),
    update: (node, r) => { setText(q(node, 'dt'), r.name); setText(q(node, 'kbd'), r.key); },
  });
}

class KeysBox extends Dialog {
  private readonly keys = el('<div class="ui-keys-cols"></div>');
  private readonly fingers = el('<div class="ui-keys-cols" hidden></div>');
  private readonly swap = el<HTMLButtonElement>('<button class="ui-btn" type="button"></button>');
  private touch = false;

  constructor() {
    super(T.cmd.title, 'keys');
    const change = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.change}</button>`);
    this.body.append(this.keys, this.fingers);
    this.foot.append(this.swap, change);
    this.swap.addEventListener('click', () => { this.touch = !this.touch; this.paint(); });
    change.addEventListener('click', () => { this.close(); openPreferences('keys'); });
    commands.onKeys(() => { if (this.isOpen) this.paint(); });
  }

  private group(host: HTMLElement, list: Group[]): void {
    patchList(host, list, {
      key: (g) => g.id,
      create: (g) => el(`<section class="ui-keys-group"><h3>${g.name}</h3><dl class="ui-keys-rows"></dl></section>`),
      update: (node, g) => paintRows(q(node, 'dl'), rowsOf(g.rows)),
    });
  }

  private paint(): void {
    this.group(this.touch ? this.fingers : this.keys, this.touch ? FINGERS : KEYS);
    setHidden(this.keys, this.touch);
    setHidden(this.fingers, !this.touch);
    setText(this.swap, this.touch ? T.showKeys : T.showGestures);
  }

  show(): void {
    this.touch = byTouch();
    this.paint();
    this.open();
  }
}

let box: KeysBox | null = null;
let pressed = 0;

export function openKeys(): void {
  box ??= new KeysBox();
  box.show();
}

commands.add({ id: 'help.keys', title: T.cmd.title, summary: T.cmd.summary, icon: 'keyboard', group: S.group.help, keys: '?', run: openKeys });

document.addEventListener('keydown', (e) => {
  if (e.key !== '?' || e.repeat) return;
  if (box?.isOpen) { e.preventDefault(); e.stopPropagation(); box.close(); pressed = 0; return; }
  pressed = performance.now();
}, true);
document.addEventListener('keyup', (e) => {
  if (!pressed || !(e.key === '?' || e.code === 'Slash')) return;
  if (box?.isOpen && performance.now() - pressed > HOLD_MS) box.close();
  pressed = 0;
}, true);
