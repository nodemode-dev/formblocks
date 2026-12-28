/** Tells the wheel of a mouse from two fingers on a trackpad. A browser reports both with the same event. */

const NOTCH = 120;
const PAD_RATIO = 3;
const SAME_ROLL_MS = 180;
const HAIR = 1e-4;
const LINE_PX = 33;
const PAGE_PX = 400;

export interface Roll {
  dx: number;
  dy: number;
  pad: boolean;
}

type Wheel = Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode' | 'ctrlKey' | 'timeStamp'> & { wheelDeltaY?: number };

const whole = (v: number): boolean => Math.abs(v - Math.round(v)) < HAIR;

/** A trackpad sends whole pixels, and its older measure is exactly three times them. A mouse sends notches of 120, or,
 *  where the system speeds the wheel up, pixels that are not whole. `size` is how large the page is drawn, because a
 *  browser divides the pixels by it and the older measure not. */
export function fromPad(e: Wheel, size = 1): boolean {
  if (e.deltaMode !== 0 || e.ctrlKey) return false;
  if (e.deltaX !== 0) return true;
  const old = e.wheelDeltaY ?? 0;
  if (old === 0 || old % NOTCH === 0) return false;
  const px = e.deltaY * size;
  return whole(px) && Math.abs(Math.abs(old) - PAD_RATIO * Math.abs(px)) < HAIR * PAD_RATIO;
}

export class WheelReader {
  private pad = false;
  private at = -Infinity;

  /** One roll or one stroke keeps the kind it began with, so a fast stroke cannot turn into a zoom half way. */
  read(e: Wheel, size = 1): Roll {
    if (e.timeStamp - this.at > SAME_ROLL_MS || e.ctrlKey) this.pad = fromPad(e, size);
    this.at = e.timeStamp;
    const px = e.deltaMode === 1 ? LINE_PX : e.deltaMode === 2 ? PAGE_PX : 1;
    return { dx: e.deltaX * px, dy: e.deltaY * px, pad: this.pad };
  }
}
