import { handlesOn, onHandles, setHandles } from '../view/move-hub';
import { LOOK_EVENT } from './app-look';
import { buildOpen } from './build-panel';
import { commands, keyLabel } from './commands';
import { docStore } from './doc-store';
import { el, q, setAttr, setClass, setTitle, store, stored } from './dom';
import { editTool, PICK_MODES, pickModeNow, setPickMode } from './edit-keys';
import { hideToolOn, onHideTool } from './hide-tool';
import { icon } from './icons';
import { joining } from './join-tool';
import { MENU_PAD } from './menu-fit';
import { onNotice } from './notice';
import { P } from './panel-strings';
import { pivotTool } from './placing';
import { RL } from './rail-strings';
import { closeRowMenu, openRowMenu, type RowAction } from './row-menu';
import { onShellMounted } from './shell';
import { S, fill } from './strings';

interface Tool { id: string; icon: string; name: string; on(): boolean; use(): void }

const E = S.edit;
const N = RL.names;
const KEY = 'formblocks.toolRail';
const HOLD_MS = 450;
const root = document.documentElement;

const alone = (): boolean => editTool() === 'select' && !handlesOn() && !pivotTool() && !joining() && !hideToolOn();

function select(): void {
  commands.run('edit.selectTool');
  if (handlesOn()) setHandles(false);
}

const wait = (id: string, ic: string, name: string, kind: ReturnType<typeof editTool>): Tool => ({
  id, icon: ic, name,
  on: () => editTool() === kind,
  use: () => { const was = editTool() === kind; select(); if (!was) commands.run(id); },
});

const toggle = (id: string, ic: string, name: string, on: () => boolean): Tool => ({
  id, icon: ic, name, on,
  use: () => { if (!on() && editTool() !== 'select') commands.run('edit.selectTool'); commands.run(id); },
});

const GROUPS: Tool[][] = [
  [
    { id: 'edit.selectTool', icon: 'select', name: N.select, on: alone, use: select },
    toggle('edit.handles', 'move', N.move, handlesOn),
    toggle('edit.pivotTool', 'turn', N.turn, pivotTool),
    toggle('edit.joinTool', 'join', N.join, joining),
  ],
  [
    wait('colours.brush', 'paint', N.paint, 'brush'),
    wait('edit.stamp', 'stamp', N.stamp, 'stamp'),
    wait('colours.sampler', 'pickColour', N.pickColour, 'sampler'),
  ],
  [
    toggle('edit.hideTool', 'hidePart', N.hide, hideToolOn),
    { id: 'build.panel', icon: 'build', name: N.build, on: buildOpen, use: () => { commands.run('build.panel'); } },
  ],
];

const shown = (): boolean => root.dataset.toolRail !== 'off';

if (stored(KEY) === 'off') root.dataset.toolRail = 'off';

commands.add({
  id: 'view.toolRail',
  title: RL.cmd.title,
  summary: RL.cmd.summary,
  icon: 'tools',
  group: S.group.view,
  checked: shown,
  run: () => {
    const next = shown() ? 'off' : 'on';
    root.dataset.toolRail = next;
    store(KEY, next);
  },
});

const modeWords = (): string => E.pickModes[pickModeNow()] ?? pickModeNow();

function titleOf(t: Tool): string {
  const c = commands.get(t.id);
  if (!c) return t.name;
  const keys = keyLabel(c.keys);
  const words = t.id === 'edit.selectTool' ? fill(P.tools.pickNow, { title: c.title, mode: modeWords(), keys }) : t.on() ? fill(P.tools.on, { title: c.title, keys }) : `${c.title} · ${keys}`;
  return keys ? words : words.replace(/ · $/, '');
}

const capital = (s: string): string => s.charAt(0).toLocaleUpperCase() + s.slice(1);

onShellMounted(({ hosts }) => {
  const rail = el(`<div class="ui-rail" role="toolbar" aria-orientation="vertical" aria-label="${P.tools.label}"><div class="ui-rail-list"><div class="ui-rail-tools"></div></div></div>`);
  const list = q(rail, '.ui-rail-list');
  const inner = q(rail, '.ui-rail-tools');
  const buttons = new Map<Tool, HTMLButtonElement>();
  for (const group of GROUPS) {
    const box = el('<div class="ui-rail-group" role="group"></div>');
    for (const t of group) {
      const b = el<HTMLButtonElement>(`<button class="ui-rail-btn" type="button" data-tool="${t.id}">${icon(t.icon)}<span class="ui-rail-name">${t.name}</span></button>`);
      b.setAttribute('aria-label', commands.get(t.id)?.title ?? t.name);
      buttons.set(t, b);
      box.append(b);
    }
    inner.append(box);
  }

  const pick = q<HTMLButtonElement>(inner, '[data-tool="edit.selectTool"]');
  const spot = el('<div class="ui-rail-spot"></div>');
  const corner = el<HTMLButtonElement>(`<button class="ui-rail-corner" type="button" aria-haspopup="menu" title="${RL.picks}" aria-label="${RL.picks}">${icon('corner')}</button>`);
  pick.replaceWith(spot);
  spot.append(pick, corner);

  const paint = (): void => {
    for (const [t, b] of buttons) {
      const on = t.on();
      setClass(b, 'is-on', on);
      setAttr(b, 'aria-pressed', String(on));
      setTitle(b, titleOf(t));
    }
    setAttr(pick, 'aria-description', modeWords());
    setAttr(corner, 'aria-description', modeWords());
    setClass(corner, 'is-on', pickModeNow() !== 'one');
  };
  let queued = false;
  const later = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; paint(); });
  };

  const pickMenu = (): void => {
    const r = pick.getBoundingClientRect();
    const rows = PICK_MODES.map((mode): RowAction => ({
      id: mode, label: capital(E.pickModes[mode] ?? mode), icon: pickModeNow() === mode ? 'check' : 'blank', on: pickModeNow() === mode, run: () => { setPickMode(mode); later(); },
    }));
    openRowMenu(rows, { x: r.right + MENU_PAD * 2, y: r.top }, pick, RL.picks);
  };

  let held = false;
  let timer = 0;
  const letGo = (): void => window.clearTimeout(timer);
  pick.addEventListener('pointerdown', (e) => {
    held = false;
    letGo();
    if (e.button === 0) timer = window.setTimeout(() => { held = true; pickMenu(); }, HOLD_MS);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) pick.addEventListener(type, letGo);
  pick.addEventListener('touchend', (e) => { if (held) e.preventDefault(); });
  pick.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    letGo();
    if (held) return;
    held = true;
    pickMenu();
  });
  corner.addEventListener('click', pickMenu);

  inner.addEventListener('click', (e) => {
    for (const [t, b] of buttons) {
      if (!b.contains(e.target as Node)) continue;
      if (t.id === 'edit.selectTool') {
        if (held && e.detail > 0) { held = false; return; }
        if ((e as PointerEvent).pointerType === 'touch' && t.on()) { pickMenu(); return; }
      }
      t.use();
      later();
    }
  });
  rail.addEventListener('keydown', (e) => {
    if (!(e.target instanceof HTMLButtonElement)) return;
    if (e.key === 'Enter' || e.key === ' ') { held = false; e.stopPropagation(); }
    if ((e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) && spot.contains(e.target)) { e.preventDefault(); e.stopPropagation(); pickMenu(); }
  });

  const edges = (): void => {
    setClass(list, 'has-above', list.scrollTop > 1);
    setClass(list, 'has-below', list.scrollHeight - list.clientHeight - list.scrollTop > 1);
  };
  let full = 0;
  const fit = (): void => {
    const room = rail.clientHeight;
    if (!room) return;
    if (!full) {
      setClass(rail, 'is-bare', false);
      full = inner.offsetHeight;
    }
    setClass(rail, 'is-bare', full > room);
    edges();
  };
  const remeasure = (): void => { full = 0; fit(); };
  list.addEventListener('scroll', () => { closeRowMenu(false); edges(); }, { passive: true });

  hosts.main.append(rail);
  new ResizeObserver(fit).observe(rail);
  document.addEventListener(LOOK_EVENT, remeasure);
  window.addEventListener('form-platform', remeasure);
  void document.fonts.ready.then(remeasure);

  onNotice(later);
  commands.onKeys(later);
  onHandles(later);
  onHideTool(later);
  docStore.onChange(later);
  for (const type of ['keyup', 'pointerup'] as const) document.addEventListener(type, later, true);
  paint();
});
