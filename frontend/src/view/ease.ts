import type { Ease } from './anim-types';

const TAU = Math.PI * 2;

function outBounce(x: number): number {
  const n = 7.5625;
  const d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) return n * (x - 1.5 / d) ** 2 + 0.75;
  if (x < 2.5 / d) return n * (x - 2.25 / d) ** 2 + 0.9375;
  return n * (x - 2.625 / d) ** 2 + 0.984375;
}

/** 0 to 1 in, 0 to 1 at the ends out; back and spring go past 1 on the way. */
export function eased(ease: Ease, share: number): number {
  const x = share <= 0 ? 0 : share >= 1 ? 1 : share;
  if (x === 0 || x === 1) return x;
  switch (ease) {
    case 'in': return x ** 3;
    case 'out': return 1 - (1 - x) ** 3;
    case 'in-out': return x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2;
    case 'bounce': return outBounce(x);
    case 'back': return 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;
    case 'spring': return 1 - Math.exp(-6 * x) * Math.cos(TAU * 1.5 * x) * (1 - x);
    default: return x;
  }
}

/** Starts and ends at rest, with no jump in speed or in acceleration. */
export const glide = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10));
