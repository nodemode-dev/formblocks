export interface TouchFeel {
  handleScale: number;
  stickSpeed: number;
  stickShown: boolean;
  stickLabel: string;
  /** Two fingers on a trackpad zoom, as the wheel does, and never turn the view. */
  wheelZooms: boolean;
  /** How large the desktop shell draws the page: 1 is its first size. */
  pageSize: number;
}

const MOUSE_REACH = 9;
const FINGER_REACH = 22;

let feel: TouchFeel = { handleScale: 1, stickSpeed: 1, stickShown: false, stickLabel: '', wheelZooms: false, pageSize: 1 };
let finger = false;
const watchers = new Set<() => void>();

const COARSE = '(pointer: coarse)';
const ALWAYS = '(min-width: 0px)';
const coarseQuery = typeof matchMedia === 'function' ? matchMedia(COARSE) : null;
const formWatchers = new Set<() => void>();
const written = new WeakMap<CSSMediaRule, string>();

const handheld = (): boolean => ['tablet', 'phone'].includes(document.documentElement.dataset.form ?? '');

export const coarse = (): boolean => handheld() || coarseQuery?.matches === true;

export function onCoarse(fn: () => void): void {
  coarseQuery?.addEventListener('change', fn);
  formWatchers.add(fn);
}

export function fitFinger(): void {
  const on = handheld();
  const walk = (rules: CSSRuleList): void => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSMediaRule) {
        const own = written.get(rule) ?? rule.media.mediaText;
        if (own.includes(COARSE)) {
          written.set(rule, own);
          const next = on ? own.replace(COARSE, ALWAYS) : own;
          if (rule.media.mediaText !== next) rule.media.mediaText = next;
        }
      }
      if (rule instanceof CSSGroupingRule) walk(rule.cssRules);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) walk(sheet.cssRules);
}

export function formChanged(): void {
  fitFinger();
  for (const fn of formWatchers) fn();
}

export const touchFeel = (): Readonly<TouchFeel> => feel;

export function setTouchFeel(change: Partial<TouchFeel>): void {
  const next = { ...feel, ...change };
  if (JSON.stringify(next) === JSON.stringify(feel)) return;
  feel = next;
  for (const fn of watchers) fn();
}

export function onTouchFeel(fn: () => void): () => void {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}

export function watchFinger(el: HTMLElement): () => void {
  const seen = (e: PointerEvent): void => { finger = e.pointerType === 'touch'; };
  el.addEventListener('pointerdown', seen, true);
  el.addEventListener('pointermove', seen, true);
  return () => {
    el.removeEventListener('pointerdown', seen, true);
    el.removeEventListener('pointermove', seen, true);
  };
}

export const byFinger = (): boolean => finger;

export const nearReach = (): number => MOUSE_REACH * Math.max(1, feel.handleScale);

export const reach = (): number => (finger ? Math.max(FINGER_REACH, nearReach()) : nearReach());
