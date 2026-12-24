import { onShellMounted } from './shell';
import { library, type Progress } from '../io/library';
import { live, type LinkState } from '../io/live';
import { askPart, colourOf, onColours, partInfo } from '../io/lookup';
import { GRID_STEPS, settings } from '../io/settings';
import { VERSION } from '../version';
import { commands, keyLabel } from './commands';
import { displayNow, FIRST as FIRST_DISPLAY, setDisplay } from './display';
import { docStore } from './doc-store';
import { el, q, setAttr, setClass, setHidden, setText, setTitle } from './dom';
import { icon } from './icons';
import { onViewportHover } from './model-view';
import { onNotice, type NoticeAction, type Tone } from './notice';
import { ANGLE_STEPS, angleStep, onPointerPlace } from './placing';
import { openRowMenu, patchRowMenu, rule, type RowAction } from './row-menu';
import { runCommand } from './run';
import { S, fill, plural } from './strings';
import { UX } from './ux-strings';
import { onWorkspace, workspace } from './workspaces';

const CLEAR_AFTER_MS = 6000;
const T = S.status;

const BAR = `<span class="ui-status-link" data-state="idle"><span class="ui-status-dot"></span></span>
<span class="ui-status-sel"></span>
<span class="ui-status-note"><span class="ui-status-message" role="status" aria-live="polite"></span><button class="ui-status-action" type="button" hidden></button></span>
<span class="ui-status-at"></span>
<span class="ui-status-right"><span class="ui-status-switches" role="toolbar" aria-label="${UX.rules.hint}"></span><span class="ui-status-away"></span></span>
<span class="ui-status-progress" data-on="false"><span class="ui-status-progress-text"></span><span class="ui-status-progress-bar"><span class="ui-status-progress-fill"></span></span></span>
<span class="ui-status-version"></span>`;

commands.add(
  { id: 'snap.toggle', title: T.snap.title, summary: T.snap.summary, icon: 'snap', group: S.group.view, keys: 'S', checked: () => settings.value.snap, run: () => { void runCommand('snap.toggle').then(() => settings.refresh()); } },
  { id: 'grid.next', title: T.grid.title, summary: T.grid.summary, icon: 'grid', group: S.group.view, keys: 'G', run: () => { void runCommand('grid.next').then(() => settings.refresh()); } },
  { id: 'grid.prev', title: T.gridPrev.title, summary: T.gridPrev.summary, icon: 'grid', group: S.group.view, keys: 'Shift+G', run: () => { void runCommand('grid.prev').then(() => settings.refresh()); } },
  { id: 'overlap.toggle', title: T.overlap.title, summary: T.overlap.summary, icon: 'overlap', group: S.group.view, keys: 'O', checked: () => ruleNow['overlap.toggle'](), run: () => { void runCommand('overlap.toggle').then(() => settings.refresh()); } },
  { id: 'floor.toggle', title: T.floor.title, summary: T.floor.summary, icon: 'floor', group: S.group.view, checked: () => ruleNow['floor.toggle'](), run: () => { void runCommand('floor.toggle').then(() => settings.refresh()); } },
  { id: 'joint.limits.toggle', title: T.limits.title, summary: T.limits.summary, icon: 'jointLimits', group: S.group.view, checked: () => ruleNow['joint.limits.toggle'](), run: () => { void runCommand('joint.ball_limits', { on: settings.value['ball_limits'] === false }).then(() => settings.refresh()); } },
  { id: 'transform.toggle', title: T.space.title, summary: T.space.summary, icon: 'axes', group: S.group.view, keys: 'Shift+M', checked: () => ruleNow['transform.toggle'](), run: () => { void runCommand('transform.toggle').then(() => settings.refresh()); } },
  { id: 'view.groundGrid', title: T.groundGrid.title, summary: T.groundGrid.summary, icon: 'grid', group: S.group.view, checked: () => ruleNow['view.groundGrid'](), run: () => setDisplay({ grid: !displayNow().grid }) },
);

function menuButton(cls: string, glyph: string, name: string, list: () => RowAction[]): HTMLButtonElement {
  const b = el<HTMLButtonElement>(`<button class="ui-status-switch ${cls}" type="button" aria-haspopup="menu" aria-expanded="false">${icon(glyph)}<span class="ui-status-switch-name">${name}</span><span class="ui-status-switch-text"></span><span class="ui-status-switch-more">${icon('chevronUp')}</span></button>`);
  b.addEventListener('click', () => {
    const r = b.getBoundingClientRect();
    openRowMenu(list(), { x: r.right, y: r.top - 4, above: true, end: true }, b, name);
  });
  return b;
}

const gridItems = (): RowAction[] => GRID_STEPS.map((g) => ({
  id: g, label: T.gridSteps[g] ?? g, icon: settings.value.grid_step === g ? 'check' : 'blank', note: UX.rules.gridNotes[g] ?? '', on: settings.value.grid_step === g,
  run: () => { void runCommand('grid.step', { step: g }).then(() => settings.refresh()); },
}));

const angleItems = (): RowAction[] => ANGLE_STEPS.map((n) => ({
  id: String(n), label: fill(S.turn.degrees, { n }), icon: angleStep() === n ? 'check' : 'blank', on: angleStep() === n,
  run: () => { void runCommand('angle.step', { step: n }).then(() => settings.refresh()); },
}));

const ruleNow = {
  'overlap.toggle': () => settings.value.overlap === true,
  'overlap.marks.toggle': () => settings.value['overlap_marks'] !== false,
  'overlap.nested.toggle': () => settings.value['overlap_nested'] === true,
  'floor.toggle': () => settings.value['floor'] !== false,
  'joint.limits.toggle': () => settings.value['ball_limits'] !== false,
  'transform.toggle': () => settings.value['transform_space'] === 'relative',
  'view.groundGrid': () => displayNow().grid !== false,
};
type RuleId = keyof typeof ruleNow;
const RULES: Array<[RuleId, string, boolean]> = [
  ['overlap.toggle', UX.rules.overlap, false],
  ['overlap.marks.toggle', UX.rules.marks, true],
  ['floor.toggle', UX.rules.floor, true],
  ['joint.limits.toggle', UX.rules.limits, true],
  ['transform.toggle', UX.rules.space, false],
  ['view.groundGrid', UX.rules.ground, true],
  ['overlap.nested.toggle', UX.rules.nested, false],
];
const FIRST_RULES = { snap: true, grid_step: 'stud', angle_step: 90, overlap: false, overlap_marks: true, overlap_nested: false, floor: true, ball_limits: true, transform_space: 'absolute' } as const;

const rulesChanged = (): boolean => RULES.some(([id, , first]) => ruleNow[id]() !== first);

function resetRules(): void {
  void settings.set({ ...FIRST_RULES });
  if (displayNow().grid !== FIRST_DISPLAY.grid) setDisplay({ grid: FIRST_DISPLAY.grid });
}

const ruleItems = (): RowAction[] => [
  ...RULES.map(([id, note]): RowAction => {
    const c = commands.get(id);
    return { id: `rule.${id}`, label: c?.title ?? id, icon: c?.icon ?? 'rules', keys: c?.keys, note, on: ruleNow[id](), stays: true, enabled: id !== 'overlap.marks.toggle' || ruleNow['overlap.toggle'](), run: () => { commands.run(id); } };
  }),
  rule('reset'),
  { id: 'rule.reset', label: UX.rules.reset, icon: 'layoutReset', note: UX.rules.resetNote, stays: true, run: resetRules },
];

type AwayWorkspace = 'animate' | 'manual';
const awayNotes = new Map<AwayWorkspace, string>([['animate', UX.away.animate], ['manual', UX.away.manual]]);
let paintAway: () => void = () => undefined;

export function setAwayNote(id: AwayWorkspace, text: string): void {
  awayNotes.set(id, text);
  paintAway();
}

function awayText(): string {
  const at = workspace();
  if (at !== 'animate' && at !== 'manual') return '';
  const s = docStore.state;
  const count = fill(UX.away.count, { parts: plural(docStore.placements.size, T.part, T.parts), steps: plural(s.steps, UX.away.step, UX.away.steps) });
  return [count, awayNotes.get(at)].filter(Boolean).join(' · ');
}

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
    return `${sub?.title || sub?.name || p.part} · ${id}`;
  }
  const info = partInfo(p.part);
  if (info === undefined) void askPart(p.part).then(() => undefined);
  const name = info?.description || p.part.replace(/\.dat$/i, '');
  const colour = colourOf(p.colour)?.label ?? String(p.colour);
  return `${name} · ${colour} · ${id}`;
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
  const away = q(bar, '.ui-status-away');
  const at = q(bar, '.ui-status-at');
  const progress = q(bar, '.ui-status-progress');
  const progressText_ = q(bar, '.ui-status-progress-text');
  const progressFill = q(bar, '.ui-status-progress-fill');
  const snap = el<HTMLButtonElement>(`<button class="ui-status-switch is-snap" type="button" data-cmd="snap.toggle" aria-label="${T.snap.title}">${icon('snap')}<span class="ui-status-switch-text"></span></button>`);
  const grid = menuButton('is-grid', 'grid', UX.rules.grid, gridItems);
  const angle = menuButton('is-angle', 'angle', UX.rules.angle, angleItems);
  const rules = menuButton('is-rules', 'rules', UX.rules.title, ruleItems);
  q(bar, '.ui-status-switches').append(snap, grid, angle, rules);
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
    setClass(rules, 'is-on', rulesChanged());
    setTitle(rules, UX.rules.hint);
    patchRowMenu(rules, ruleItems);
  };
  paintSwitches();
  settings.onChange(paintSwitches);
  commands.onKeys(paintSwitches);

  paintAway = (): void => {
    const words = awayText();
    setText(away, words);
    setTitle(away, words);
  };
  const paintDoc = (): void => {
    const selWords = selectionText();
    setText(sel, selWords);
    setTitle(sel, selWords);
    paintAway();
  };
  docStore.onChange(paintDoc);
  onColours(paintDoc);
  onWorkspace(() => paintAway());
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
