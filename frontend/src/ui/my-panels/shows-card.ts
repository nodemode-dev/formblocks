import { AR } from '../arrange/strings';
import { commands } from '../commands';
import { el, q, setHidden, setText } from '../dom';
import { icon } from '../icons';
import { panelRow, toggleField } from '../panel-parts';
import { onShellMounted } from '../shell';
import { S, fill } from '../strings';
import { W } from '../workspace-strings';
import { workspace } from '../workspaces';
import { firstOff, onShows, setOff, setShows, showable, showsNow } from './shows';
import { SHOWS } from './store';
import { MP } from './strings';

const T = MP.shows;

export interface ShowRow { node: HTMLElement; paint(): void }

export const showRows = (rowOf: (label: string, control: HTMLElement) => HTMLElement): ShowRow[] => SHOWS.map((what) => {
  const label = T.names[what];
  const field = toggleField({ label, value: showsNow(what), onChange: (on) => setShows(what, on) });
  const node = rowOf(label, field.node);
  return {
    node,
    paint: () => {
      setHidden(node, !showable(what));
      if (field.value() !== showsNow(what)) field.set(showsNow(what));
    },
  };
});

export const showsNote = (): string => fill(T.note, { name: W.names[workspace()] });
export const resetShows = (): void => setOff(firstOff(workspace()));

let toggle: (() => void) | null = null;

commands.add({ id: 'view.shows', title: T.cmd.title, summary: T.cmd.summary, icon: 'view', group: S.group.view, run: () => toggle?.() });

onShellMounted(({ hosts }) => {
  const card = el(`<section class="mp-card" role="dialog" aria-label="${T.title}" tabindex="-1" hidden><header class="mp-card-head"><h3 class="mp-card-title">${T.title}</h3><button class="ui-icon-btn" type="button" aria-label="${S.close}" title="${S.close}">${icon('close')}</button></header><p class="ui-note mp-card-note"></p><div class="mp-card-rows"></div><footer class="mp-card-foot"><button class="ui-btn mp-card-arrange" type="button">${icon('panelFloat')}<span>${AR.row.open}</span></button><button class="ui-btn mp-card-reset" type="button">${T.reset}</button></footer></section>`);
  const rows = showRows((label, control) => panelRow(label, control).node);
  q(card, '.mp-card-rows').append(...rows.map((r) => r.node));
  hosts.root.append(card);
  let back: HTMLElement | null = null;
  const paint = (): void => {
    if (card.hidden) return;
    setText(q(card, '.mp-card-note'), showsNote());
    for (const r of rows) r.paint();
  };
  const close = (): void => {
    const inside = card.contains(document.activeElement);
    setHidden(card, true);
    if (inside && back?.isConnected) back.focus({ preventScroll: true });
  };
  toggle = () => {
    if (!card.hidden) { close(); return; }
    back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setHidden(card, false);
    paint();
    card.focus({ preventScroll: true });
  };
  q(card, '.mp-card-head > button').addEventListener('click', close);
  q(card, '.mp-card-reset').addEventListener('click', resetShows);
  q(card, '.mp-card-arrange').addEventListener('click', () => { close(); commands.run('view.arrange'); });
  card.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    close();
  });
  onShows(paint);
});
