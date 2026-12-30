import { handlesOn, onHandles, setHandles } from '../view/move-hub';
import { LOOK_EVENT } from './app-look';
import { buildOpen } from './build-panel';
import { XT } from './extra-strings';
import { flexOpen } from './flex-panel';
import { commands, keyLabel } from './commands';
import { docStore } from './doc-store';
import { orderNodes } from './dock-panels/move-node';
import { el, q, setAttr, setClass, setHidden, setHtml, setText, setTitle } from './dom';
import { editTool, PICK_MODES, pickModeNow, setPickMode } from './edit-keys';
import { hideToolOn, onHideTool } from './hide-tool';
import { icon } from './icons';
import { joining } from './join-tool';
import { MENU_PAD } from './menu-fit';
import { entryOf } from './my-panels/entries';
import { setShows, showsNow } from './my-panels/shows';
import { copyOf, DIVIDER, mine, onMine, setMine, type Button, type Rail } from './my-panels/store';
import { MP } from './my-panels/strings';
import { onNotice } from './notice';
import { P } from './panel-strings';
import { onPivotAiming, pivotAiming, pivotTool } from './placing';
import { RL } from './rail-strings';
import { closeRowMenu, openRowMenu, rule, type RowAction } from './row-menu';
import { onShellMounted } from './shell';
import { S, fill } from './strings';
import { TL } from './tool-strings';
import { onWorkspace, workspace } from './workspaces';

interface Tool { id: string; icon: string; name: string; on(): boolean; use(): void }

const E = S.edit;
const N = RL.names;
const SELECT = 'window:edit.selectTool';
const IN_SCENE = new Set([SELECT, 'window:edit.handles', 'window:edit.pivotTool', 'window:edit.movePivot']);
const HOLD_MS = 450;
const root = document.documentElement;

const alone = (): boolean => editTool() === 'select' && !handlesOn() && !pivotTool() && !pivotAiming() && !joining() && !hideToolOn();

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
    toggle('edit.movePivot', 'pivotMove', TL.pivot.rail, pivotAiming),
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
    { id: 'flex.panel', icon: 'flex_hose', name: XT.flex.title, on: flexOpen, use: () => { commands.run('flex.panel'); } },
  ],
];

const shown = (): boolean => showsNow('rail');
const runOf = (t: Tool): string => `window:${t.id}`;
const BUILT = new Map(GROUPS.flat().map((t) => [runOf(t), t]));

export const isBuilt = (run: string): boolean => BUILT.has(run);
export const builtTools = (): Button[] => [...BUILT].map(([run, t]) => ({ run, name: t.name, icon: t.icon }));
export const firstRail = (): Rail => ({ side: 'left', names: true, off: [], tools: GROUPS.flatMap((g, i) => [...(i ? [{ run: DIVIDER }] : []), ...g.map((t) => ({ run: runOf(t) }))]) });

export function railNow(): Rail {
  const kept = mine('tool_rail');
  if (!kept) return firstRail();
  const r = copyOf(kept);
  r.tools.push(...[...BUILT.keys()].filter((run) => !r.off.includes(run) && !r.tools.some((t) => t.run === run)).map((run) => ({ run })));
  return r;
}

export function railFace(b: Button): { icon: string; name: string } {
  const t = BUILT.get(b.run);
  const e = t ? null : entryOf(b.run);
  return { icon: b.icon ?? t?.icon ?? e?.icon ?? 'command', name: b.name ?? t?.name ?? e?.title ?? b.run.slice(b.run.indexOf(':') + 1) };
}

export function setRail(next: Rail | null): void {
  setMine({ tool_rail: next && JSON.stringify(next) !== JSON.stringify(firstRail()) ? next : null });
}

export const onRail = (run: string): boolean => railNow().tools.some((t) => t.run === run);

export function putOnRail(b: Button): void {
  const r = railNow();
  if (r.tools.some((t) => t.run === b.run)) return;
  r.off = r.off.filter((run) => run !== b.run);
  r.tools.push(b);
  setRail(r);
}

export function takeOffRail(run: string): void {
  const r = railNow();
  r.tools = r.tools.filter((t) => t.run !== run);
  if (isBuilt(run) && !r.off.includes(run)) r.off.push(run);
  setRail(r);
}

function shownGroups(): Button[][] {
  const groups: Button[][] = [[]];
  for (const b of railNow().tools) {
    if (b.run === DIVIDER) { groups.push([]); continue; }
    if (workspace() === 'scene' && isBuilt(b.run) && !IN_SCENE.has(b.run)) continue;
    if (!isBuilt(b.run) && b.run.startsWith('window:') && !entryOf(b.run)) continue;
    groups[groups.length - 1]?.push(b);
  }
  return groups.filter((g) => g.length);
}

const added = (b: Button): Tool => ({
  id: b.run, ...railFace(b),
  on: () => entryOf(b.run)?.on === true,
  use: () => entryOf(b.run)?.go(),
});

commands.add({
  id: 'view.toolRail',
  title: RL.cmd.title,
  summary: RL.cmd.summary,
  icon: 'tools',
  group: S.group.view,
  checked: shown,
  run: () => setShows('rail', !shown()),
});

const modeWords = (): string => E.pickModes[pickModeNow()] ?? pickModeNow();

function titleOf(t: Tool): string {
  const e = BUILT.has(runOf(t)) ? null : entryOf(t.id);
  if (e) return [e.title, e.keys].filter(Boolean).join(' · ');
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
  const made = new Map<string, HTMLButtonElement>();
  const buttons = new Map<Tool, HTMLButtonElement>();
  const boxes: HTMLElement[] = [];
  const buttonOf = (run: string): HTMLButtonElement => {
    const have = made.get(run);
    if (have) return have;
    const b = el<HTMLButtonElement>('<button class="ui-rail-btn" type="button"><span class="ui-rail-icon"></span><span class="ui-rail-name"></span></button>');
    b.dataset.tool = isBuilt(run) ? run.slice(run.indexOf(':') + 1) : run;
    made.set(run, b);
    return b;
  };

  const pick = buttonOf(SELECT);
  const spot = el('<div class="ui-rail-spot"></div>');
  const corner = el<HTMLButtonElement>(`<button class="ui-rail-corner" type="button" aria-haspopup="menu" title="${RL.picks}" aria-label="${RL.picks}">${icon('corner')}</button>`);
  spot.append(pick, corner);

  const arrange = (): void => {
    const { side, names } = railNow();
    setAttr(root, 'data-rail-side', side);
    setAttr(root, 'data-rail-names', names ? 'on' : 'off');
    const groups = shownGroups();
    while (boxes.length < groups.length) {
      const box = el('<div class="ui-rail-group" role="group"></div>');
      boxes.push(box);
      inner.append(box);
    }
    buttons.clear();
    const kept = new Set<HTMLElement>();
    groups.forEach((group, i) => {
      const nodes = group.map((b) => {
        const node = buttonOf(b.run);
        const built = BUILT.get(b.run);
        const face = railFace(b);
        setHtml(q(node, '.ui-rail-icon'), icon(face.icon), face.icon);
        setText(q(node, '.ui-rail-name'), face.name);
        setAttr(node, 'aria-label', (built && commands.get(built.id)?.title) ?? face.name);
        buttons.set(built ?? added(b), node);
        const outer = b.run === SELECT ? spot : node;
        kept.add(outer);
        return outer;
      });
      orderNodes(boxes[i] as HTMLElement, nodes);
    });
    for (const box of boxes) for (const node of Array.from(box.children)) if (!kept.has(node as HTMLElement)) node.remove();
    boxes.forEach((box, i) => setHidden(box, i >= groups.length));
  };

  const paint = (): void => {
    for (const [t, b] of buttons) {
      const e = BUILT.has(runOf(t)) ? null : entryOf(t.id);
      const on = t.on();
      setClass(b, 'is-on', on);
      if (e && e.on === undefined) b.removeAttribute('aria-pressed');
      else setAttr(b, 'aria-pressed', String(on));
      if (e) setAttr(b, 'aria-disabled', String(!e.enabled));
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

  const beside = (node: HTMLElement): { x: number; y: number; end?: boolean } => {
    const r = node.getBoundingClientRect();
    return root.dataset.railSide === 'right' ? { x: r.left - MENU_PAD * 2, y: r.top, end: true } : { x: r.right + MENU_PAD * 2, y: r.top };
  };

  const ownRows = (run: string): RowAction[] => {
    const customise = commands.get('view.railCustomise');
    return [
      ...(run ? [{ id: 'off', label: MP.add.offRail, icon: 'eyeOff', run: () => takeOffRail(run) }] : []),
      ...(customise ? [{ id: 'customise', label: customise.title, icon: customise.icon, hint: customise.summary, run: () => customise.run() }] : []),
    ];
  };

  const pickMenu = (): void => {
    const rows = PICK_MODES.map((mode): RowAction => ({
      id: mode, label: capital(E.pickModes[mode] ?? mode), icon: pickModeNow() === mode ? 'check' : 'blank', on: pickModeNow() === mode, run: () => { setPickMode(mode); later(); },
    }));
    openRowMenu([...rows, rule('rail'), ...ownRows(SELECT)], beside(pick), pick, RL.picks);
  };

  const ownMenu = (from: HTMLElement): void => {
    const run = [...made].find(([, b]) => b === from)?.[0] ?? '';
    openRowMenu(ownRows(run), beside(from), from, P.tools.label);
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
  rail.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const at = e.target as HTMLElement;
    if (!spot.contains(at)) ownMenu(at.closest<HTMLElement>('.ui-rail-btn') ?? rail);
  });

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
    if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      e.preventDefault();
      e.stopPropagation();
      if (spot.contains(e.target)) pickMenu();
      else ownMenu(e.target);
    }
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
    setClass(rail, 'is-bare', root.dataset.railNames === 'off' || full > room);
    edges();
  };
  const remeasure = (): void => { full = 0; fit(); };
  list.addEventListener('scroll', () => { closeRowMenu(false); edges(); }, { passive: true });

  const rebuild = (): void => {
    arrange();
    paint();
    remeasure();
  };
  onMine((changed) => { if (changed.has('tool_rail') || changed.has('my_panels')) rebuild(); });
  onWorkspace(rebuild);

  arrange();
  hosts.main.append(rail);
  new ResizeObserver(fit).observe(rail);
  document.addEventListener(LOOK_EVENT, remeasure);
  window.addEventListener('form-platform', remeasure);
  void document.fonts.ready.then(remeasure);

  onNotice(later);
  commands.onKeys(later);
  onHandles(later);
  onHideTool(later);
  onPivotAiming(later);
  docStore.onChange(later);
  for (const type of ['keyup', 'pointerup'] as const) document.addEventListener(type, later, true);
  paint();
});
