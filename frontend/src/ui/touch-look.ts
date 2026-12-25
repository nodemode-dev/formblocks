import { settings } from '../io/settings';
import { coarse, onCoarse, setTouchFeel } from '../view/touch-hub';
import { TK } from './touch-strings';

const MOUSE_PERCENT = 100;
const FINGER_PERCENT = 150;

export const handlePercent = (): number => {
  const own = settings.value['handle_size'];
  return typeof own === 'number' ? own : coarse() ? FINGER_PERCENT : MOUSE_PERCENT;
};

export const stickPercent = (): number => Number(settings.value['stick_speed'] ?? 100);

export const stickShown = (): boolean => settings.ready && (coarse() || settings.value['stick_mouse'] === true);

export function previewTouch(change: { handle_size?: number; stick_speed?: number }): void {
  setTouchFeel({
    ...(change.handle_size === undefined ? {} : { handleScale: change.handle_size / 100 }),
    ...(change.stick_speed === undefined ? {} : { stickSpeed: change.stick_speed / 100 }),
  });
}

export function applyTouchFeel(): void {
  setTouchFeel({ handleScale: handlePercent() / 100, stickSpeed: stickPercent() / 100, stickShown: stickShown(), stickLabel: TK.stick });
}

settings.onChange(applyTouchFeel);
onCoarse(applyTouchFeel);
applyTouchFeel();
