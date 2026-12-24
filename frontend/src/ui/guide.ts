import '../styles/guide.css';
import { library } from '../io/library';
import { recentFiles } from '../io/recent';
import { coarse } from '../view/touch-hub';
import { chooseColour } from './colours-host';
import { commands, keyLabel } from './commands';
import { currentColour, onCurrentColour } from './current-colour';
import { anyDialogOpen } from './dialogs';
import { docStore, type DocChange } from './doc-store';
import { el, q, setAttr, setHidden, setText, store, stored } from './dom';
import { blankTab } from './file-actions';
import { GD } from './guide-strings';
import { closeHome, homeOpen, onHome } from './home';
import { icon } from './icons';
import { openHelp } from './help-card';
import { cancelPick, heldPart, holding, onPick, pick } from './placing';
import { onPlayOpen, playOpen } from './play-bar';
import { makeRing, seen, type Ring } from './point-at';
import { runCommand } from './run';
import { onShellMounted, type ShellHosts } from './shell';
import { S, fill } from './strings';
import { onWorkspace, openWorkspace, workspace } from './workspaces';

const T = GD.guide;
const KEY = 'formblocks.guide';
const EVERY_MS = 160;
const DONE_MS = 520;
const GAP = 14;
const EDGE = 12;
const BRICK = '3001';
const BRICK_UP = -24;
const YELLOW = 14;
const RED = 4;
const TURNS = /^edit\.(turn|tip|roll)/;

type StepId = 'library' | 'pick' | 'place' | 'turn' | 'colour' | 'play';
interface Step { id: StepId; title: string; icon: string; text(): string; target(): HTMLElement | null; act?(): void }

let shell: ShellHosts | null = null;
let open = false;
let auto = false;
let steps: Step[] = [];
let at = 0;
let done = new Set<StepId>();
let ring: Ring | null = null;
let timer = 0;
let moving = 0;
let card: HTMLElement | null = null;
let spot = '';
const watchers = new Set<() => void>();

export const guideOpen = (): boolean => open;
export function onGuide(fn: () => void): void { watchers.add(fn); }
const tell = (): void => {
  document.documentElement.dataset.guide = open ? 'on' : 'off';
  for (const fn of watchers) fn();
};

const find = (sel: string): HTMLElement | null => {
  const all = shell ? Array.from(shell.root.querySelectorAll<HTMLElement>(sel)) : [];
  return all.find((n) => seen(n)) ?? null;
};
const partsShown = (): boolean => seen(shell?.root.querySelector<HTMLElement>('.pp-root') ?? null);
const coloursShown = (): boolean => seen(shell?.root.querySelector<HTMLElement>('.cp-root') ?? null);
const edgeButton = (side: 'left' | 'right'): HTMLElement | null => find(`.ui-edge-tab[data-side="${side}"]`);

const STEPS: Record<StepId, Step> = {
  library: { id: 'library', title: T.library.title, icon: 'download', text: () => T.library.text, target: () => find('.ui-library-card') },
  pick: {
    id: 'pick', title: T.pick.title, icon: 'brick',
    text: () => (partsShown() ? T.pick.text : T.pick.narrow),
    target: () => find('.pp-root') ?? edgeButton('left'),
    act: () => pick(BRICK, RED),
  },
  place: {
    id: 'place', title: T.place.title, icon: 'drawerParts',
    text: () => (coarse() ? T.place.touch : T.place.text),
    target: () => null,
    act: () => {
      const part = heldPart() ?? BRICK;
      void runCommand('part.place', { part, colour: currentColour(), position: [0, BRICK_UP, 0], snap: false });
    },
  },
  turn: {
    id: 'turn', title: T.turn.title, icon: 'turn',
    text: () => {
      const key = keyLabel(commands.get('edit.turn')?.keys);
      return find('.fb-touchkeys[data-group="turn"]') || !key ? T.turn.touch : fill(T.turn.text, { key });
    },
    target: () => find('.fb-touchkeys[data-group="turn"]') ?? find('.ui-rail-btn[data-tool="edit.pivotTool"]'),
    act: () => { commands.run('edit.turn'); },
  },
  colour: {
    id: 'colour', title: T.colour.title, icon: 'paint',
    text: () => (coloursShown() ? T.colour.text : T.colour.narrow),
    target: () => find('.cp-root') ?? edgeButton('right'),
    act: () => chooseColour(currentColour() === YELLOW ? RED : YELLOW),
  },
  play: {
    id: 'play', title: T.play.title, icon: 'playBuild', text: () => T.play.text,
    target: () => find('[data-cmd="view.playBuild"]'),
    act: () => { commands.run('view.playBuild'); },
  },
};

const FACE = `<section class="ui-guide" role="dialog" aria-modal="false" aria-labelledby="ui-guide-title" tabindex="-1" hidden>
<span class="ui-guide-arrow" aria-hidden="true"></span>
<div class="ui-guide-head"><span class="ui-guide-icon" aria-hidden="true"></span><span class="ui-guide-count"></span><button class="ui-icon-btn ui-guide-close" type="button" title="${T.skip}" aria-label="${T.skip}">${icon('close')}</button></div>
<div class="ui-guide-say" aria-live="polite"><h2 class="ui-guide-title" id="ui-guide-title"></h2><p class="ui-guide-text"></p></div>
<div class="ui-guide-foot"><span class="ui-guide-dots" aria-hidden="true"></span><button class="ui-btn ui-guide-second" type="button"></button><button class="ui-btn ui-btn-primary ui-guide-first" type="button">${T.done}</button></div>
</section>`;

const current = (): Step | undefined => steps[at];
const ended = (): boolean => open && at >= steps.length;

function away(): boolean {
  return homeOpen() || anyDialogOpen() || workspace() !== 'build' || document.visibilityState === 'hidden';
}

function paint(): void {
  if (!card) return;
  const s = current();
  const last = !s;
  const picture = q(card, '.ui-guide-icon');
  const glyph = moving ? 'check' : s?.icon ?? 'check';
  if (picture.dataset.icon !== glyph) { picture.dataset.icon = glyph; picture.innerHTML = icon(glyph); }
  setAttr(card, 'data-done', String(moving !== 0 || last));
  setText(q(card, '.ui-guide-count'), last ? '' : fill(T.count, { n: at + 1, of: steps.length }));
  setText(q(card, '.ui-guide-title'), s?.title ?? T.end.title);
  setText(q(card, '.ui-guide-text'), s ? s.text() : T.end.text);
  const second = q<HTMLButtonElement>(card, '.ui-guide-second');
  setText(second, last ? T.more : T.doIt);
  setHidden(second, !last && !s?.act);
  setHidden(q(card, '.ui-guide-first'), !last);
  const dots = q(card, '.ui-guide-dots');
  setHidden(dots, last);
  while (dots.childElementCount < steps.length) dots.append(el('<i></i>'));
  while (dots.childElementCount > steps.length) dots.lastElementChild?.remove();
  Array.from(dots.children).forEach((d, i) => setAttr(d, 'data-at', i < at ? 'past' : i === at ? 'now' : 'next'));
}

type Side = 'right' | 'left' | 'bottom' | 'top' | 'none';

function place(target: DOMRect | null): void {
  if (!card || !shell) return;
  const w = card.offsetWidth, h = card.offsetHeight;
  const main = shell.main.getBoundingClientRect();
  const W = window.innerWidth, H = window.innerHeight;
  let side: Side = 'none';
  let x = main.left + (main.width - w) / 2, y = main.top + EDGE;
  if (target) {
    const room: Array<[Side, boolean]> = [
      ['right', target.right + GAP + w + EDGE <= W],
      ['left', target.left - GAP - w - EDGE >= 0],
      ['top', target.top - GAP - h - EDGE >= 0],
      ['bottom', target.bottom + GAP + h + EDGE <= H],
    ];
    if (target.width > target.height * 1.5 || W < 600) room.push(...room.splice(0, 2));
    side = room.find(([, ok]) => ok)?.[0] ?? 'none';
    const tall = target.height > H / 2;
    const midY = tall ? target.top + H / 5 : target.top + target.height / 2 - h / 2;
    const midX = target.left + target.width / 2 - w / 2;
    if (side === 'right') { x = target.right + GAP; y = midY; }
    else if (side === 'left') { x = target.left - GAP - w; y = midY; }
    else if (side === 'top') { x = midX; y = target.top - GAP - h; }
    else if (side === 'bottom') { x = midX; y = target.bottom + GAP; }
    else { x = main.left + (main.width - w) / 2; y = target.top > H / 2 ? main.top + EDGE : H - h - EDGE; }
  }
  x = Math.round(Math.max(EDGE, Math.min(x, W - w - EDGE)));
  y = Math.round(Math.max(EDGE, Math.min(y, H - h - EDGE)));
  const point = !target ? 0 : side === 'left' || side === 'right' ? (target.height > H / 2 ? 28 : target.top + target.height / 2 - y) : target.left + target.width / 2 - x;
  const along = Math.round(Math.max(18, Math.min(point, (side === 'left' || side === 'right' ? h : w) - 18)));
  const now = `${side} ${x} ${y} ${along}`;
  if (now === spot) return;
  spot = now;
  setAttr(card, 'data-side', side);
  card.style.transform = `translate(${x}px, ${y}px)`;
  card.style.setProperty('--at', `${along}px`);
}

function tick(): void {
  if (!open || !card) return;
  const hide = away();
  if (!hide) {
    const s = current();
    if (s?.id === 'library' && library.usable) { finish('library'); }
    if (!moving && s) setText(q(card, '.ui-guide-text'), s.text());
    setHidden(card, false);
    place(ring?.over(moving ? null : s?.target() ?? null) ?? null);
  } else {
    setHidden(card, true);
    ring?.over(null);
  }
}

function finish(id: StepId): void {
  if (!open) return;
  if (id === 'place') done.add('pick');
  done.add(id);
  const s = current();
  if (!s || moving || !done.has(s.id)) return;
  moving = window.setTimeout(() => {
    moving = 0;
    while (at < steps.length && done.has(steps[at]!.id)) at++;
    if (ended() && holding()) cancelPick();
    paint();
    tick();
  }, DONE_MS);
  paint();
}

function close(): void {
  if (!open) return;
  open = false;
  window.clearInterval(timer);
  window.clearTimeout(moving);
  moving = 0;
  const held = card?.contains(document.activeElement);
  if (card) setHidden(card, true);
  ring?.remove();
  ring = null;
  spot = '';
  if (held) shell?.root.querySelector<HTMLElement>('[data-cmd="help.here"]')?.focus({ preventScroll: true });
  tell();
}

function mount(): HTMLElement {
  const node = el(FACE);
  q(node, '.ui-guide-close').addEventListener('click', () => { store(KEY, 'seen'); close(); });
  q(node, '.ui-guide-first').addEventListener('click', close);
  q(node, '.ui-guide-second').addEventListener('click', () => {
    if (ended()) { close(); openHelp(); return; }
    if (!moving) current()?.act?.();
  });
  node.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    store(KEY, 'seen');
    close();
  });
  document.body.append(node);
  return node;
}

function begin(byItself: boolean): void {
  if (open) close();
  auto = byItself;
  open = true;
  store(KEY, 'seen');
  at = 0;
  done = new Set();
  steps = [...(library.usable ? [] : [STEPS.library]), STEPS.pick, STEPS.place, STEPS.turn, STEPS.colour, STEPS.play];
  card ??= mount();
  ring = makeRing();
  paint();
  timer = window.setInterval(tick, EVERY_MS);
  tick();
  tell();
}

export async function startGuide(): Promise<void> {
  closeHome();
  openWorkspace('build');
  if (!blankTab() && !(await runCommand('tabs.new'))) return;
  if (holding()) cancelPick();
  begin(false);
  card?.focus({ preventScroll: true });
}

function changed(c: DocChange): void {
  if (!open) return;
  if (c.reset && c.before) {
    if (auto && at === 0 && docStore.placements.size) { close(); return; }
    return;
  }
  for (const id of c.touched) {
    const p = docStore.placements.get(id);
    if (!p) continue;
    const added = c.changes?.added.some((x) => x.id === id) ?? false;
    if (added) { finish('place'); continue; }
    if (current()?.id === 'colour' && p.colour === currentColour()) finish('colour');
  }
}

let asked = false;
function maybe(): void {
  if (asked || open || stored(KEY) || !docStore.ready || homeOpen() || !library.status || workspace() !== 'build' || !blankTab()) return;
  asked = true;
  void recentFiles().then((list) => {
    if (list.length) { store(KEY, 'seen'); return; }
    if (!open && !homeOpen() && blankTab() && workspace() === 'build') begin(true);
    else asked = false;
  }, () => { asked = false; });
}

commands.add({ id: 'help.guide', title: T.cmd.title, summary: T.cmd.summary, icon: 'guide', group: S.group.help, run: () => { void startGuide(); } });

onPick((part) => { if (open && part) finish('pick'); });
commands.onRun((id) => { if (open && TURNS.test(id) && done.has('place')) finish('turn'); });
onCurrentColour(() => { if (open && done.has('place')) finish('colour'); });
onPlayOpen(() => { if (open && playOpen()) finish('play'); });

onShellMounted(({ hosts }) => {
  shell = hosts;
  docStore.onChange((c) => { changed(c); maybe(); });
  library.onChange(maybe);
  onHome(() => { tick(); maybe(); });
  onWorkspace(() => { tick(); maybe(); });
  window.addEventListener('resize', tick);
});
