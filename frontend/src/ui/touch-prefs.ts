import { GRID_LDU, LIFT_STEPS, settings } from '../io/settings';
import { onCoarse } from '../view/touch-hub';
import { mirrorHands } from './arrange/place';
import { AR } from './arrange/strings';
import { commands } from './commands';
import { el, setText } from './dom';
import { icon } from './icons';
import { S, fill } from './strings';
import { TK } from './touch-strings';
import { handlePercent, previewTouch, stickPercent } from './touch-look';

type RowFn = (words: string, label: string, note: string, control: HTMLElement) => HTMLElement;
type ToggleFn = (label: string) => HTMLInputElement;
type ChoiceFn = (label: string, options: Array<[string, string]>) => HTMLSelectElement;
type SliderFn = (label: string, min: number, max: number, step: number, say: string) => { box: HTMLElement; input: HTMLInputElement; show(n: number): void };

const pairs = (words: Record<string, string>): Array<[string, string]> => Object.entries(words);

export function liftRow(row: RowFn, choice: ChoiceFn): HTMLElement {
  const lift = choice(TK.lift.label, LIFT_STEPS.map((v): [string, string] => [v, TK.lift.values[v] ?? v]));
  lift.addEventListener('change', () => { void settings.set({ lift_step: lift.value }); });
  const paint = (): void => {
    lift.value = String(settings.value['lift_step'] ?? 'grid');
    if (lift.options[0]) setText(lift.options[0], fill(TK.lift.values['grid'] ?? '', { n: GRID_LDU[settings.value.grid_step].up }));
  };
  settings.onChange(paint);
  paint();
  return row('nudge up down lift height step plate brick half stud ldu page', TK.lift.label, TK.lift.note, lift);
}

export function touchPage(rows: HTMLElement, row: RowFn, toggle: ToggleFn, choice: ChoiceFn, slider: SliderFn): () => void {
  const percent = S.prefs.space.brightness.value;
  const keys = choice(TK.keys.label, pairs(TK.keys.values));
  const side = choice(TK.side.label, pairs(TK.side.values));
  const size = choice(TK.size.label, pairs(TK.size.values));
  const speed = slider(TK.speed.label, 25, 300, 25, percent);
  const mouse = toggle(TK.mouse.label);
  const wheel = choice(TK.wheel.label, pairs(TK.wheel.values));
  const handles = slider(TK.handles.label, 50, 250, 10, percent);
  const places = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${icon('panelFloat')}<span>${AR.row.open}</span></button>`);
  rows.append(
    row('arrange move place buttons overlay view cube stick keys bar customise', AR.row.label, AR.row.note, places),
    row('touch keys buttons hide show tablet phone', TK.keys.label, TK.keys.note, keys),
    row('touch keys left right hand thumb side', TK.side.label, TK.side.note, side),
    row('touch keys stick size small medium large', TK.size.label, '', size),
    row('stick joystick speed turn orbit view', TK.speed.label, TK.speed.note, speed.box),
    row('stick joystick mouse show', TK.mouse.label, TK.mouse.note, mouse),
    row('mouse wheel trackpad touchpad scroll zoom orbit turn two fingers', TK.wheel.label, TK.wheel.note, wheel),
    row('handles gizmo arrows rings pivot size scale',TK.handles.label, TK.handles.note, handles.box),
  );
  const paint = (): void => {
    keys.value = String(settings.value['touch_keys'] ?? 'auto');
    side.value = String(settings.value['touch_side'] ?? 'right');
    size.value = String(settings.value['touch_size'] ?? 'medium');
    speed.show(stickPercent());
    mouse.checked = settings.value['stick_mouse'] === true;
    wheel.value = String(settings.value['wheel'] ?? 'auto');
    handles.show(handlePercent());
  };
  keys.addEventListener('change', () => { void settings.set({ touch_keys: keys.value }); });
  side.addEventListener('change', () => {
    mirrorHands();
    void settings.set({ touch_side: side.value });
  });
  places.addEventListener('click', () => {
    places.closest('dialog')?.close();
    commands.run('view.arrange');
  });
  size.addEventListener('change', () => { void settings.set({ touch_size: size.value }); });
  mouse.addEventListener('change', () => { void settings.set({ stick_mouse: mouse.checked }); });
  wheel.addEventListener('change', () => { void settings.set({ wheel: wheel.value }); });
  speed.input.addEventListener('input', () => previewTouch({ stick_speed: Number(speed.input.value) }));
  speed.input.addEventListener('change', () => { void settings.set({ stick_speed: Number(speed.input.value) }); });
  handles.input.addEventListener('input', () => previewTouch({ handle_size: Number(handles.input.value) }));
  handles.input.addEventListener('change', () => { void settings.set({ handle_size: Number(handles.input.value) }); });
  settings.onChange(paint);
  onCoarse(paint);
  paint();
  return () => {
    void settings.set({ touch_keys: 'auto', touch_side: 'right', touch_size: 'medium', stick_speed: 100, stick_mouse: false, wheel: 'auto', handle_size: null }).then(() => {
      speed.input.value = String(stickPercent());
      handles.input.value = String(handlePercent());
      speed.show(stickPercent());
      handles.show(handlePercent());
    });
  };
}
