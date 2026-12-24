import type { Recipe } from '../../view/anim-types';
import { eased } from '../../view/ease';

const W = 96;
const H = 56;
const HIGH = 11;
const FLOOR = 51;
const ROWS: Array<Array<[number, number]>> = [[[20, 18], [39, 18], [58, 18]], [[20, 8], [29, 18], [48, 18], [67, 9]], [[29, 9], [39, 18], [58, 9]]];
const NS = 'http://www.w3.org/2000/svg';
const REST = 0.52;
const LONG = 2.6;

interface Brick { x: number; y: number; row: number; i: number; n: number }
const BRICKS: Brick[] = ROWS.flatMap((row, r) => row.map(([x, w], i) => ({ x: x + w / 2, y: FLOOR - r * HIGH - HIGH / 2, row: r, i, n: 0, w }))).map((b, n) => ({ ...b, n }));
const WIDE = ROWS.flat().map(([, w]) => w);
const noise = (n: number): number => { const v = Math.sin((n + 1) * 78.233) * 43758.5453; return v - Math.floor(v); };

const SORT: Record<Recipe['order'], (b: Brick) => number> = {
  build: (b) => b.n, 'bottom-up': (b) => b.row * 10 + b.i, 'top-down': (b) => -b.row * 10 + b.i, 'inside-out': (b) => Math.abs(b.x - W / 2), 'outside-in': (b) => -Math.abs(b.x - W / 2),
  'left-right': (b) => b.x, 'front-back': (b) => b.x * 0.3 + b.row, colour: (b) => (b.n % 3) * 10 + b.n, random: (b) => noise(b.n),
};
const GROUP: Record<Recipe['group'], (b: Brick) => number> = { part: (b) => b.n, step: (b) => b.row, layer: (b) => b.row, colour: (b) => b.n % 3 };

export interface Mini { node: SVGSVGElement; set(recipe: Recipe | null, how?: { reverse?: boolean; swing?: boolean; near?: boolean }): void; play(on: boolean): void }

const running = new Set<(now: number) => void>();
let frame = 0;
const tick = (now: number): void => {
  for (const fn of running) fn(now);
  frame = running.size ? requestAnimationFrame(tick) : 0;
};
export const calm = (): boolean => document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A little wall of bricks that arrives the way a recipe says: a drawn picture at rest, moving while its card is pointed at. */
export function miniWall(): Mini {
  const node = document.createElementNS(NS, 'svg');
  node.setAttribute('viewBox', `0 0 ${W} ${H}`);
  node.setAttribute('class', 'an-mini');
  node.setAttribute('aria-hidden', 'true');
  const all = document.createElementNS(NS, 'g');
  const floor = document.createElementNS(NS, 'path');
  floor.setAttribute('d', `M10 ${FLOOR + 1}H${W - 10}`);
  floor.setAttribute('class', 'an-mini-floor');
  const ghosts = BRICKS.map(() => document.createElementNS(NS, 'path'));
  const bricks = BRICKS.map((b) => {
    const p = document.createElementNS(NS, 'path');
    const w = WIDE[b.n] ?? 9;
    const stud = w > 10 ? `M${-w / 4 - 2} ${-HIGH / 2}v-1.8h4v1.8M${w / 4 - 2} ${-HIGH / 2}v-1.8h4v1.8` : `M-2 ${-HIGH / 2}v-1.8h4v1.8`;
    p.setAttribute('d', `M${-w / 2 + 0.4} ${-HIGH / 2 + 0.4}h${w - 0.8}v${HIGH - 0.8}h${-(w - 0.8)}z${stud}`);
    p.setAttribute('class', `an-mini-brick is-${b.n % 3}`);
    const g = ghosts[b.n];
    if (g) { g.setAttribute('d', p.getAttribute('d') ?? ''); g.setAttribute('class', 'an-mini-ghost'); g.setAttribute('transform', `translate(${b.x} ${b.y})`); }
    return p;
  });
  all.append(...ghosts, ...bricks);
  node.append(floor, all);
  let recipe: Recipe | null = null;
  let how: { reverse?: boolean; swing?: boolean; near?: boolean } = {};
  let starts: number[] = [];
  let each = 0.3;
  let span = 1;
  let began = 0;

  const plan = (): void => {
    if (!recipe) return;
    const r = recipe;
    const order = [...BRICKS].sort((a, b) => SORT[r.order](a) - SORT[r.order](b));
    const groups = [...new Set(order.map(GROUP[r.group]))];
    const apart = r.each * (1 - r.overlap) + r.pause;
    span = (r.each + apart * (groups.length - 1)) || 1;
    each = r.each / span;
    starts = BRICKS.map((b) => (apart * groups.indexOf(GROUP[r.group](b))) / span);
  };
  const draw = (share: number): void => {
    const r = recipe;
    const t = how.reverse ? 1 - share : share;
    all.setAttribute('transform', how.swing ? `translate(${W / 2} 0) scale(${(0.72 + 0.28 * Math.cos(share * Math.PI * 2)).toFixed(3)} 1) translate(${-W / 2} 0)` : how.near ? `translate(${W / 2} ${H / 2}) scale(${(1.5 - 0.5 * Math.max(0, share * 5 - 4)).toFixed(3)}) translate(${-W / 2} ${-H / 2 - 4 + share * 8})` : '');
    BRICKS.forEach((b, n) => {
      const p = bricks[n];
      const g = ghosts[n];
      if (!p || !g) return;
      const raw = r ? (t - (starts[n] ?? 0)) / each : 1;
      const at = r ? eased(r.ease, raw) : 1;
      const k = 1 - at;
      const far = 0.13;
      const away = Math.atan2(b.y - 34, b.x - W / 2 || 0.1);
      const sweep = (r?.spiral ?? 0) * Math.PI * 2 * k;
      const out = (r?.outward ?? 0) * far * k;
      const ring = r?.spiral ? Math.hypot(b.x - W / 2, b.y - 34) : 0;
      const x = b.x + (r?.from.across ?? 0) * far * k + (r?.from.toward ?? 0) * -0.03 * k + (ring ? Math.cos(away + sweep) * (ring + out) - Math.cos(away) * ring : Math.cos(away) * out) + (noise(n) - 0.5) * 2 * (r?.scatter ?? 0) * far * k;
      const y = b.y - (r?.from.up ?? 0) * far * k + (ring ? (Math.sin(away + sweep) * (ring + out) - Math.sin(away) * ring) * 0.4 : Math.sin(away) * out * 0.7) + (noise(n + 40) - 0.5) * (r?.scatter ?? 0) * far * k;
      const size = Math.max(0.01, 1 + ((r?.size ?? 1) - 1) * k);
      const turn = ((r?.spin ?? 0) * 0.5 + (r?.tip ?? 0)) * k;
      p.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${turn.toFixed(1)}) scale(${size.toFixed(3)})`);
      const seen = raw <= 0 ? 0 : 1 + ((r?.opacity ?? 1) - 1) * Math.max(0, 1 - raw * 1.4);
      const old = r && raw > 1 && t < 0.98 ? r.dim : 0;
      p.style.opacity = String(Math.max(0, seen * (1 - old * 0.7)).toFixed(2));
      p.classList.toggle('is-lit', r?.edges === 'accent' && raw > 0 && raw < 1);
      g.style.opacity = r?.ghost && raw < 1 ? '1' : '0';
    });
  };
  const step = (now: number): void => {
    if (!node.isConnected) { running.delete(step); return; }
    const t = ((now - began) / 1000) % (LONG + 0.7);
    draw(Math.min(1, t / LONG));
  };
  return {
    node,
    set: (next, more = {}) => {
      if (JSON.stringify([next, more]) === JSON.stringify([recipe, how]) && starts.length) return;
      recipe = next;
      how = more;
      plan();
      if (!running.has(step)) draw(next ? REST : 1);
    },
    play: (on) => {
      if (on === running.has(step) || (on && calm())) return;
      if (on) {
        began = performance.now();
        running.add(step);
        if (!frame) frame = requestAnimationFrame(tick);
      } else {
        running.delete(step);
        draw(recipe ? REST : 1);
      }
    },
  };
}
