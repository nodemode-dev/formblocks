import './view-tools.css';
import { el } from './dom';

export const viewTools = (hud: HTMLElement): HTMLElement => {
  const there = hud.querySelector<HTMLElement>(':scope > .ui-view-tools');
  if (there) return there;
  const made = el('<div class="ui-view-tools"></div>');
  hud.append(made);
  return made;
};
