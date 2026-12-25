import { el, escapeHtml, setAttr, setClass } from '../dom';
import { notice } from '../notice';
import { SC } from '../scene-strings';
import { fill } from '../strings';
import { reveal } from './reveal';
import { onSceneUi, setupNow, useSetup } from './store';

const T = SC.setups;
type Beam = [x: number, y: number, colour: string, wide: number];
interface Look { sky: [string, string]; brick: [front: string, side: string, top: string]; beams: Beam[]; sun?: [x: number, y: number, r: number, colour: string]; pane?: true }

const dark = (colour: string, by: number): string => `color-mix(in srgb, var(${colour}) ${by}%, var(--lamp-night))`;
const lit = (colour: string, by: number): string => `color-mix(in srgb, var(--lamp-brick) ${100 - by}%, var(${colour}))`;

const LOOKS: Record<string, Look> = {
  'built-in': { sky: ['--lamp-room', '--lamp-room'], brick: [lit('--lamp-white', 0), dark('--lamp-brick', 78), lit('--lamp-white', 28)], beams: [] },
  'three-point': { sky: [dark('--lamp-room', 55), dark('--lamp-room', 25)], brick: [lit('--lamp-white', 10), dark('--lamp-brick', 55), lit('--lamp-white', 40)], beams: [[8, 6, '--lamp-warm', 9], [66, 10, '--lamp-cool', 7], [42, 2, '--lamp-white', 4]] },
  'soft-studio': { sky: ['--lamp-white', '--lamp-room'], brick: [lit('--lamp-white', 18), dark('--lamp-brick', 88), lit('--lamp-white', 45)], beams: [] },
  'window-light': { sky: [dark('--lamp-warm', 45), dark('--lamp-room', 40)], brick: [lit('--lamp-warm', 15), dark('--lamp-brick', 45), lit('--lamp-warm', 45)], beams: [], pane: true },
  sunset: { sky: ['--lamp-pink', '--lamp-warm'], brick: [lit('--lamp-warm', 35), dark('--lamp-brick', 40), lit('--lamp-warm', 55)], beams: [], sun: [13, 30, 7, '--lamp-gold'] },
  'top-light': { sky: ['--lamp-night', dark('--lamp-room', 22)], brick: [dark('--lamp-brick', 55), dark('--lamp-brick', 40), lit('--lamp-white', 60)], beams: [[37, 0, '--lamp-white', 17]] },
  night: { sky: ['--lamp-night', dark('--lamp-cool', 28)], brick: [dark('--lamp-brick', 48), dark('--lamp-brick', 28), dark('--lamp-cool', 72)], beams: [], sun: [59, 10, 5, '--lamp-cool'] },
  stage: { sky: ['--lamp-night', dark('--lamp-room', 14)], brick: [lit('--lamp-pink', 22), dark('--lamp-sky', 52), lit('--lamp-white', 35)], beams: [[6, 0, '--lamp-pink', 11], [68, 0, '--lamp-sky', 11]] },
};

const paintOf = (colour: string): string => (colour.startsWith('--') ? `var(${colour})` : colour);

function picture(id: string): string {
  const look = LOOKS[id] as Look;
  const [top, low] = look.sky.map(paintOf);
  const [front, side, up] = look.brick;
  const beams = look.beams.map(([x, y, colour, wide]) => `<path d="M${x} ${y}L${37 - wide} 41H${37 + wide}Z" style="fill:var(${colour})" opacity="0.34"/><circle cx="${x}" cy="${y + 1}" r="2.6" style="fill:var(${colour})"/>`).join('');
  const sun = look.sun ? `<circle cx="${look.sun[0]}" cy="${look.sun[1]}" r="${look.sun[2]}" style="fill:var(${look.sun[3]})"/>` : '';
  const pane = look.pane ? '<path d="M5 6h12v16H5z" style="fill:var(--lamp-white)" opacity="0.9"/><path d="M11 6v16M5 14h12" style="stroke:var(--lamp-night)" stroke-width="1.2" opacity="0.7"/><path d="M17 6L52 41H18L5 22z" style="fill:var(--lamp-warm)" opacity="0.3"/>' : '';
  return `<svg viewBox="0 0 74 48" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="fb-sky-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${top}"/><stop offset="1" style="stop-color:${low}"/></linearGradient></defs><rect width="74" height="48" fill="url(#fb-sky-${id})"/><rect y="38" width="74" height="10" style="fill:var(--lamp-night)" opacity="0.18"/>${sun}${pane}${beams}<ellipse cx="38" cy="41" rx="19" ry="3" style="fill:var(--lamp-night)" opacity="0.4"/><path d="M22 25h22v15H22z" style="fill:${front}"/><path d="M44 25l8-5v15l-8 5z" style="fill:${side}"/><path d="M22 25l8-5h22l-8 5z" style="fill:${up}"/><path d="M28.5 19.5h6v3h-6zM40 19.5h6v3h-6z" style="fill:${front}"/><ellipse cx="31.5" cy="19.5" rx="3" ry="1.3" style="fill:${up}"/><ellipse cx="43" cy="19.5" rx="3" ry="1.3" style="fill:${up}"/></svg>`;
}

export function mountSetups(host: HTMLElement): void {
  const grid = el(`<div class="ui-setups" role="group" aria-label="${escapeHtml(T.title)}"></div>`);
  const cards = Object.keys(T.names).filter((id) => LOOKS[id]).map((id) => {
    const card = el<HTMLButtonElement>(`<button class="ui-setup" type="button" aria-pressed="false"><span class="ui-setup-pic">${picture(id)}</span><span class="ui-setup-name">${escapeHtml(T.names[id] ?? id)}</span></button>`);
    card.dataset.rig = id;
    card.title = T.hint;
    return card;
  });
  grid.append(...cards);
  let busy = false;
  grid.addEventListener('click', (e) => {
    const rig = (e.target as Element).closest<HTMLElement>('.ui-setup')?.dataset.rig;
    if (!rig || busy) return;
    busy = true;
    void useSetup(rig).then((ok) => {
      if (!ok) return;
      notice(fill(T.done, { name: T.names[rig] ?? rig }), 'ok');
      reveal('light');
    }).finally(() => { busy = false; });
  });
  host.append(grid);
  onSceneUi(() => {
    const now = setupNow();
    for (const card of cards) {
      setClass(card, 'is-on', card.dataset.rig === now);
      setAttr(card, 'aria-pressed', String(card.dataset.rig === now));
    }
  });
}
