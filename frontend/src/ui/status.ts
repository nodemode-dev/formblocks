import { onShellMounted } from './shell';
import { library, type Progress } from '../io/library';
import { live, type LinkState } from '../io/live';
import { askPart, colourOf, onColours, partInfo } from '../io/lookup';
import { GRID_STEPS, settings } from '../io/settings';
import { VERSION } from '../version';
import { commands, keyLabel } from './commands';
import { displayNow, setDisplay } from './display';
import { docStore } from './doc-store';
import { el, q, setAttr, setClass, setHidden, setText, setTitle } from './dom';
import { icon } from './icons';
import { onViewportHover } from './model-view';
import { onNotice, type NoticeAction, type Tone } from './notice';
import { ANGLE_STEPS, angleStep, onPointerPlace } from './placing';
import { openRowMenu, type RowAction } from './row-menu';
import { runCommand } from './run';
import { S, fill, plural } from './strings';

const CLEAR_AFTER_MS = 6000;
const T = S.status;

const BAR = `<span class="ui-status-link" data-state="idle"><span class="ui-status-dot"></span></span>
<span class="ui-status-sel"></span>
<span class="ui-status-note"><span class="ui-status-message" role="status" aria-live="polite"></span><button class="ui-status-action" type="button" hidden></button></span>
<span class="ui-status-step"></span>
<span class="ui-status-at"></span>
<span class="ui-status-switches"></span>
<span class="ui-status-progress" data-on="false"><span class="ui-status-progress-text"></span><span class="ui-status-progress-bar"><span class="ui-status-progress-fill"></span></span></span>
<span class="ui-status-version"></span>`;

commands.add(
  { id: 'snap.toggle', title: T.snap.title, summary: T.snap.summary, icon: 'snap', group: S.group.view, keys: 'S', run: () => { void runCommand('snap.toggle').then(() => settings.refresh()); } },
  { id: 'grid.next', title: T.grid.title, summary: T.grid.summary, icon: 'grid', group: S.group.view, keys: 'G', run: () => { void runCommand('grid.next').then(() => settings.refresh()); } },
  { id: 'grid.prev', title: T.gridPrev.title, summary: T.gridPrev.summary, icon: 'grid', group: S.group.view, keys: 'Shift+G', run: () => { void runCommand('grid.prev').then(() => settings.refresh()); } },
  { id: 'overlap.toggle', title: T.overlap.title, summary: T.overlap.summary, icon: 'overlap', group: S.group.view, keys: 'O', run: () => { void runCommand('overlap.toggle').then(() => settings.refresh()); } },
  { id: 'floor.toggle', title: T.floor.title, summary: T.floor.summary, icon: 'layoutHorizontal', group: S.group.view, run: () => { void runCommand('floor.toggle').then(() => settings.refresh()); } },
  { id: 'joint.limits.toggle', title: T.limits.title, summary: T.limits.summary, icon: 'rotate', group: S.group.view, run: () => { void runCommand('joint.ball_limits', { on: settings.value['ball_limits'] === false }).then(() => settings.refresh()); } },
  { id: 'transform.toggle', title: T.space.title, summary: T.space.summary, icon: 'handles', group: S.group.view, keys: 'Shift+M', run: () => { void runCommand('transform.toggle').then(() => settings.refresh()); } },
  { id: 'view.groundGrid', title: T.groundGrid.title, summary: T.groundGrid.summary, icon: 'grid', group: S.group.view, run: () => setDisplay({ grid: !displayNow().grid }) },
);

function switchButton(id: string, cls: string, menu = false): HTMLButtonElement {
  const c = commands.get(id);
  const b = el<HTMLButtonElement>(`<button class="ui-status-switch ${cls}" type="button" ${menu ? 'aria-haspopup="menu"' : `data-cmd="${id}"`}>${icon(c?.icon ?? 'info')}<span class="ui-status-switch-text"></span></button>`);
  b.setAttribute('aria-label', c?.title ?? id);
  return b;
}

function stepMenu(b: HTMLButtonElement, label: string, list: () => RowAction[]): void {
  b.addEventListener('click', () => {
    const r = b.getBoundingClientRect();
    openRowMenu(list(), { x: r.left, y: r.top - 4, above: true }, b, label);
  });
}

const gridItems = (): RowAction[] => GRID_STEPS.map((g) => ({
  id: g, label: T.gridSteps[g] ?? g, icon: 'grid', hint: T.gridHints[g] ?? '', on: settings.value.grid_step === g,
  run: () => { void runCommand('grid.step', { step: g }).then(() => settings.refresh()); },
}));

const angleItems = (): RowAction[] => ANGLE_STEPS.map((n) => ({
  id: String(n), label: fill(S.turn.degrees, { n }), icon: 'rotate', on: angleStep() === n,
  run: () => { void runCommand('angle.step', { step: n }).then(() => settings.refresh()); },
}));

function selectionText(): string {
  const ids = docStore.state.selection;
  if (!ids.length) return T.nothing;
  const colours = new Set(ids.map((id) => docStore.placements.get(id)?.colour));
  return fill(T.selected, { parts: plural(ids.length, T.part, T.parts), colours: plural(colours.size, T.colour, T.colours) });
}

function hoverText(id: string): string {
  const p = docStore.placements.get(id);
  if (!p) return id;
  if (p.use) {
    const sub = docStore.byName(p.part);
    return `${id} · ${sub?.title || sub?.name || p.part}`;
  }
  const info = partInfo(p.part);
  if (info === undefined) void askPart(p.part).then(() => undefined);
  const name = info?.description || p.part.replace(/\.dat$/i, '');
  const colour = colourOf(p.colour)?.label ?? String(p.colour);
  return `${id} · ${name} · ${colour}`;
}

function progressText(p: Progress): string {
  const pct = p.total ? Math.floor((p.done / p.total) * 100) : null;
  const word = T.stages[p.stage] ?? T.working;
  return pct === null ? word : `${word} ${pct}%`;
}

onShellMounted(({ hosts }) => {
  const bar = hosts.status;
  bar.innerHTML = BAR;
  const link = q(bar, '.ui-status-link');
  const sel = q(bar, '.ui-status-sel');
  const message = q(bar, '.ui-status-message');
  const action = q<HTMLButtonElement>(bar, '.ui-status-action');
  let acting: (() => void) | null = null;
  action.addEventListener('click', () => { const run = acting; acting = null; setHidden(action, true); run?.(); });
  const step = q(bar, '.ui-status-step');
  const at = q(bar, '.ui-status-at');
  const progress = q(bar, '.ui-status-progress');
  const progressText_ = q(bar, '.ui-status-progress-text');
  const progressFill = q(bar, '.ui-status-progress-fill');
  const snap = switchButton('snap.toggle', 'is-snap');
  const grid = switchButton('grid.next', 'is-grid', true);
  const overlap = switchButton('overlap.toggle', 'is-overlap');
  const angle = switchButton('angle.next', 'is-angle', true);
  const floor = switchButton('floor.toggle', 'is-floor');
  const limits = switchButton('joint.limits.toggle', 'is-limits');
  const space = switchButton('transform.toggle', 'is-space');
  const ground = switchButton('view.groundGrid', 'is-ground');
  stepMenu(grid, T.grid.title, gridItems);
  stepMenu(angle, S.turn.next.title, angleItems);
  q(bar, '.ui-status-switches').append(snap, grid, angle, space, overlap, floor, limits, ground);
  setText(q(bar, '.ui-status-version'), `${S.app} ${VERSION}`);

  const paintLink = (s: LinkState): void => {
    setAttr(link, 'data-state', s);
    setTitle(link, T.link[s]);
    setAttr(link, 'aria-label', T.link[s]);
  };
  paintLink(live.state);
  live.onState(paintLink);

  const keyed = (text: string, id: string, back?: string): string => [text, [keyLabel(commands.get(id)?.keys), back ? keyLabel(commands.get(back)?.keys) : ''].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  const paintSwitches = (): void => {
    const v = settings.value;
    setClass(snap, 'is-on', v.snap);
    setAttr(snap, 'aria-pressed', String(v.snap));
    setText(q(snap, '.ui-status-switch-text'), v.snap ? T.snap.on : T.snap.off);
    setTitle(snap, keyed(T.snap.summary, 'snap.toggle'));
    setText(q(grid, '.ui-status-switch-text'), T.gridSteps[v.grid_step]);
    setTitle(grid, keyed(T.gridMenu, 'grid.next', 'grid.prev'));
    setText(q(angle, '.ui-status-switch-text'), fill(S.turn.degrees, { n: angleStep() }));
    setTitle(angle, keyed(T.angleMenu, 'angle.next', 'angle.prev'));
    setClass(overlap, 'is-on', v.overlap);
    setAttr(overlap, 'aria-pressed', String(v.overlap));
    setText(q(overlap, '.ui-status-switch-text'), v.overlap ? T.overlap.on : T.overlap.off);
    setTitle(overlap, keyed(T.overlap.summary, 'overlap.toggle'));
    const floorOn = v['floor'] !== false;
    setClass(floor, 'is-on', floorOn);
    setAttr(floor, 'aria-pressed', String(floorOn));
    setText(q(floor, '.ui-status-switch-text'), floorOn ? T.floor.on : T.floor.off);
    setTitle(floor, keyed(T.floor.summary, 'floor.toggle'));
    const limitsOn = v['ball_limits'] !== false;
    setClass(limits, 'is-on', limitsOn);
    setAttr(limits, 'aria-pressed', String(limitsOn));
    setText(q(limits, '.ui-status-switch-text'), limitsOn ? T.limits.on : T.limits.off);
    setTitle(limits, keyed(T.limits.summary, 'joint.limits.toggle'));
    const relative = v['transform_space'] === 'relative';
    setClass(space, 'is-on', relative);
    setAttr(space, 'aria-pressed', String(relative));
    setText(q(space, '.ui-status-switch-text'), relative ? T.space.relative : T.space.absolute);
    setTitle(space, keyed(T.space.summary, 'transform.toggle'));
    const shown = displayNow().grid;
    setClass(ground, 'is-on', shown);
    setAttr(ground, 'aria-pressed', String(shown));
    setText(q(ground, '.ui-status-switch-text'), shown ? T.groundGrid.on : T.groundGrid.off);
    setTitle(ground, keyed(T.groundGrid.summary, 'view.groundGrid'));
  };
  paintSwitches();
  settings.onChange(paintSwitches);
  commands.onKeys(paintSwitches);

  const paintDoc = (): void => {
    const s = docStore.state;
    const selWords = selectionText();
    setText(sel, selWords);
    setTitle(sel, selWords);
    const sub = docStore.editing();
    const where = !sub || sub.main ? T.main : (sub.title || sub.name);
    const stepWords = fill(T.step, { step: s.step, steps: s.steps, where });
    setText(step, stepWords);
    setTitle(step, stepWords);
  };
  docStore.onChange(paintDoc);
  onColours(paintDoc);
  paintDoc();

  let timer = 0;
  let noticeShown = false;
  let hoverId: string | null = null;
  const say = (text: string, tone: Tone, act?: NoticeAction): void => {
    window.clearTimeout(timer);
    noticeShown = true;
    acting = act?.run ?? null;
    if (act) setText(action, act.label);
    setHidden(action, !act);
    setAttr(message, 'data-tone', tone);
    setText(message, text);
    setTitle(message, text);
    if (tone !== 'error' && !act) timer = window.setTimeout(() => { noticeShown = false; paintHover(); }, CLEAR_AFTER_MS);
  };
  const paintHover = (): void => {
    if (noticeShown) return;
    acting = null;
    setHidden(action, true);
    setAttr(message, 'data-tone', 'hint');
    setText(message, hoverId ? hoverText(hoverId) : '');
    setTitle(message, hoverId ? hoverText(hoverId) : '');
  };
  onViewportHover((id) => { hoverId = id; paintHover(); });
  onNotice(({ text, tone, over, action: act }) => {
    if (!over) { say(text, tone, act); return; }
    if (!noticeShown || message.textContent !== text) return;
    window.clearTimeout(timer);
    noticeShown = false;
    paintHover();
  });
  docStore.onFailure(() => say(T.readFailed, 'error'));
  live.onState((s) => { if (s === 'open' && message.dataset.tone === 'error') { noticeShown = false; paintHover(); } });

  onPointerPlace((p) => {
    if (!p) { setText(at, ''); return; }
    const [x = 0, y = 0, z = 0] = p.map((v) => Math.round(v * 100) / 100);
    setText(at, fill(T.at, { x, y, z }));
  });

  const paintProgress = (p: Progress | null): void => {
    setAttr(progress, 'data-on', String(!!p));
    if (!p) return;
    setText(progressText_, progressText(p));
    progressFill.style.transform = `scaleX(${p.total ? Math.min(1, p.done / p.total) : 0.1})`;
  };
  library.onChange((_s, p) => paintProgress(p));
});
