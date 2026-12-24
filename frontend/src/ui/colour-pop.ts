import type { Colour } from '../io/api';
import { colourOf, colourTable } from '../io/lookup';
import { chooseColour } from './colours-host';
import { docStore } from './doc-store';
import { showPanel } from './dock-panels';
import { el, patchList, q, setAttr, setClass, setHidden, setTitle } from './dom';
import { barFloor, MENU_PAD } from './menu-fit';
import { WORDS } from './palette/strings';
import { roving, settleRoving } from './roving';
import { onShellMounted } from './shell';
import { UX } from './ux-strings';

const USED = 16;
const GROUPS = ['solid', 'transparent'] as const;
const C = WORDS.colours;

let pop: HTMLElement | null = null;
let from: HTMLElement | null = null;

function make(): HTMLElement {
  if (pop) return pop;
  const section = (name: string, title: string): string => `<p class="ui-colour-pop-head" data-for="${name}">${title}</p><div class="ui-colour-pop-grid" data-group="${name}"></div>`;
  pop = el(`<div class="ui-colour-pop" role="dialog" aria-label="${UX.bar.colourHint}" hidden>${section('used', C.quickNames['used'] ?? '')}${GROUPS.map((g) => section(g, C.groups[g] ?? g)).join('')}<button class="ui-btn ui-colour-pop-all" type="button">${UX.bar.allColours}</button></div>`);
  const node = pop;
  node.addEventListener('click', (e) => {
    const dot = (e.target as HTMLElement).closest<HTMLElement>('.ui-colour-dot');
    if (dot) { chooseColour(Number(dot.dataset.key)); closeColours(true); }
  });
  q(node, '.ui-colour-pop-all').addEventListener('click', () => { closeColours(); showPanel('colours'); });
  const dots = (): HTMLElement[] => Array.from(node.querySelectorAll<HTMLElement>('.ui-colour-dot'));
  roving(node, dots, () => undefined);
  node.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); closeColours(true); }
  });
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Node;
    if (!node.hidden && !node.contains(t) && !from?.contains(t)) closeColours();
  }, true);
  window.addEventListener('resize', () => closeColours());
  window.addEventListener('blur', () => closeColours());
  (document.getElementById('overlay-root') ?? document.body).append(node);
  return node;
}

function usedColours(): Colour[] {
  const seen = new Map<number, number>();
  for (const p of docStore.placements.values()) if (!p.use) seen.set(p.colour, (seen.get(p.colour) ?? 0) + 1);
  return [...seen].sort((a, b) => b[1] - a[1]).slice(0, USED).map(([code]) => colourOf(code)).filter((c) => c !== undefined);
}

export function closeColours(refocus = false): void {
  if (!pop || pop.hidden) return;
  pop.hidden = true;
  if (from) setAttr(from, 'aria-expanded', 'false');
  if (refocus) from?.focus();
  from = null;
}

export function openColours(at: HTMLElement): void {
  if (pop && !pop.hidden) { closeColours(); return; }
  void colourTable().then((t) => {
    if (!at.isConnected || !docStore.state.selection.length) return;
    const node = make();
    const now = new Set(docStore.state.selection.map((id) => docStore.placements.get(id)?.colour));
    const fill = (name: string, list: Colour[]): void => {
      setHidden(q(node, `[data-for="${name}"]`), !list.length);
      patchList<Colour>(q(node, `[data-group="${name}"]`), list, {
        key: (c) => String(c.code),
        create: (c) => el(`<button class="ui-colour-dot" type="button" style="background:${c.value}"></button>`),
        update: (n, c) => {
          setTitle(n, `${c.label} (${c.code})`);
          setAttr(n, 'aria-label', c.label);
          setClass(n, 'is-current', now.size === 1 && now.has(c.code));
        },
      });
    };
    fill('used', usedColours());
    for (const g of GROUPS) fill(g, t.colours.filter((c) => c.swatch && c.group === g));
    from = at;
    setAttr(at, 'aria-expanded', 'true');
    node.hidden = false;
    const r = at.getBoundingClientRect();
    const left = Math.max(MENU_PAD, Math.min(r.left, window.innerWidth - node.offsetWidth - MENU_PAD));
    node.style.left = `${left}px`;
    node.style.top = `${Math.max(barFloor(), Math.min(r.bottom + MENU_PAD * 2, window.innerHeight - node.offsetHeight - MENU_PAD))}px`;
    node.scrollTop = 0;
    const dots = Array.from(node.querySelectorAll<HTMLElement>('.ui-colour-dot'));
    const current = dots.find((d) => d.classList.contains('is-current')) ?? dots[0];
    settleRoving(dots, current);
    current?.focus({ preventScroll: true });
  }, () => showPanel('colours'));
}

onShellMounted(() => { docStore.onChange((c) => { if (c.reset) closeColours(); }); });
