import type { StepInfo } from '../io/api';
import { commands, keyLabel, type WindowCommand } from './commands';
import { docStore } from './doc-store';
import { viewExtras, whenExtras } from '../view/extras';
import { el, patchList, q, setAttr, setClass, setDisabled, setText, setTitle, store, stored } from './dom';
import { icon } from './icons';
import { onPlayOpen, playOpen } from './play-bar';
import { roving, settleRoving } from './roving';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { S, fill, plural } from './strings';

const T = S.steps;

function goto(index: number): void {
  const s = docStore.state;
  const to = Math.max(1, Math.min(s.steps, index));
  if (to !== s.step) void runCommand('step.goto', { index: to });
}

const cmd = (id: string, words: { title: string; summary: string }, ic: string, keys: string, run: () => void, enabled?: () => boolean): WindowCommand =>
  ({ id, title: words.title, summary: words.summary, icon: ic, group: S.group.step, keys, run, ...(enabled ? { enabled } : {}) });

const notFirst = (): boolean => docStore.state.step > 1;
const notLast = (): boolean => docStore.state.step < docStore.state.steps;

function moveSelection(by: number): void {
  const ids = docStore.state.selection;
  if (!ids.length) return;
  const steps = ids.map((id) => docStore.placements.get(id)?.step ?? 1);
  const to = Math.max(1, Math.min(...steps) + by);
  void runCommand('step.move_parts', { ids, step: Math.min(to, docStore.state.steps + 1) });
}

const FADE_KEY = 'formblocks.fadeSteps';
let fading = stored(FADE_KEY) !== 'off';
const fadeWatchers = new Set<() => void>();

function lookNow(): void {
  const x = viewExtras();
  if (!x) return;
  const s = docStore.state;
  x.setFade(fading);
  x.setLastStep(s.steps > 1 && s.step === s.steps ? s.step : null);
}

function toggleFade(): void {
  fading = !fading;
  store(FADE_KEY, fading ? 'on' : 'off');
  lookNow();
  for (const fn of fadeWatchers) fn();
}

export const fadeOn = (): boolean => fading;
export function setFade(on: boolean): void { if (on !== fading) toggleFade(); }
export function onFade(fn: () => void): void { fadeWatchers.add(fn); }

docStore.onChange(() => lookNow());
whenExtras(lookNow);

commands.add(
  { id: 'step.fade', title: S.walk.fade.title, summary: S.walk.fade.summary, icon: 'fade', group: S.group.step, run: toggleFade },
  cmd('step.first', T.first, 'first', 'Home', () => goto(1), notFirst),
  cmd('step.prev', T.prev, 'prev', ',', () => goto(docStore.state.step - 1), notFirst),
  cmd('step.next', T.next, 'next', '.', () => goto(docStore.state.step + 1), notLast),
  cmd('step.last', T.last, 'last', 'End', () => goto(docStore.state.steps), notLast),
  cmd('step.break', T.brk, 'stepBreak', 'Mod+Enter', () => { void runCommand('step.break_after'); }),
  cmd('step.selectionBack', T.back, 'prev', 'Shift+,', () => moveSelection(-1), () => docStore.state.selection.length > 0),
  cmd('step.selectionOn', T.on, 'next', 'Shift+.', () => moveSelection(1), () => docStore.state.selection.length > 0),
);

const CHIP = '<button class="ui-step-chip" type="button" role="tab"></button>';

function button(id: string): HTMLButtonElement {
  const c = commands.get(id);
  const b = el<HTMLButtonElement>(`<button class="ui-icon-btn" type="button" data-cmd="${id}">${icon(c?.icon ?? 'info')}</button>`);
  b.title = c ? `${c.title} · ${keyLabel(c.keys)}` : id;
  b.setAttribute('aria-label', c?.title ?? id);
  return b;
}

onShellMounted(({ hosts }) => {
  const strip = hosts.strip;
  strip.innerHTML = '<div class="ui-strip-nav"></div><span class="ui-strip-label"></span><div class="ui-strip-chips" role="tablist"></div><div class="ui-strip-tools"></div>';
  const nav = q(strip, '.ui-strip-nav');
  const label = q(strip, '.ui-strip-label');
  const chips = q(strip, '.ui-strip-chips');
  const first = button('step.first');
  const prev = button('step.prev');
  const next = button('step.next');
  const last = button('step.last');
  nav.append(first, prev, next, last);
  const brk = button('step.break');
  const fade = button('step.fade');
  fade.title = S.walk.fade.title;
  const paintFade = (): void => {
    setClass(fade, 'is-on', fading);
    setAttr(fade, 'aria-pressed', String(fading));
  };
  fadeWatchers.add(paintFade);
  paintFade();
  const play = button('view.playBuild');
  const paintPlay = (): void => {
    setClass(play, 'is-on', playOpen());
    setAttr(play, 'aria-pressed', String(playOpen()));
  };
  onPlayOpen(paintPlay);
  paintPlay();
  q(strip, '.ui-strip-tools').append(fade, brk, play, button('file.manual'));
  setAttr(chips, 'aria-label', S.region.strip);

  chips.addEventListener('click', (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLElement>('.ui-step-chip');
    if (chip?.dataset.key) goto(Number(chip.dataset.key));
  });
  roving(chips, () => Array.from(chips.querySelectorAll<HTMLElement>('.ui-step-chip')), (chip) => goto(Number(chip.dataset.key)), false);

  const paint = (): void => {
    const s = docStore.state;
    const sub = docStore.editing();
    const steps: StepInfo[] = sub?.steps ?? [];
    setText(label, fill(T.label, { step: s.step, steps: s.steps }));
    setDisabled(first, !notFirst());
    setDisabled(prev, !notFirst());
    setDisabled(next, !notLast());
    setDisabled(last, !notLast());
    patchList<StepInfo>(chips, steps, {
      key: (st) => String(st.number),
      create: () => el(CHIP),
      update: (node, st) => {
        setText(node, String(st.number));
        const on = st.number === s.step;
        setClass(node, 'is-current', on);
        setClass(node, 'is-later', st.number > s.step);
        setClass(node, 'is-empty', st.placements.length === 0);
        setAttr(node, 'aria-selected', String(on));
        setTitle(node, `${st.name ? `${st.name} · ` : ''}${fill(T.chip, { n: st.number, parts: plural(st.placements.length, S.status.part, S.status.parts) })}`);
      },
    });
    const current = chips.querySelector<HTMLElement>('.is-current');
    settleRoving(Array.from(chips.querySelectorAll<HTMLElement>('.ui-step-chip')), current ?? undefined);
    if (current) {
      const left = current.offsetLeft - chips.offsetLeft;
      if (left < chips.scrollLeft || left + current.offsetWidth > chips.scrollLeft + chips.clientWidth) chips.scrollLeft = left - chips.clientWidth / 2;
    }
  };
  docStore.onChange(paint);
  paint();

  hosts.root.addEventListener('mouseup', (e) => {
    if (e.button !== 3 && e.button !== 4) return;
    e.preventDefault();
    commands.run(e.button === 3 ? 'step.prev' : 'step.next');
  });
});
