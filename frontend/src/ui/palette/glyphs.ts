import { icon } from '../icons';

const s = (body: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const OWN: Record<string, string> = {
  star: s('<path class="pal-star-fill" d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>'),
  grip: s('<path d="M9 6.5v.01M15 6.5v.01M9 12v.01M15 12v.01M9 17.5v.01M15 17.5v.01"/>'),
  sizeSmall: s('<rect x="8" y="8" width="8" height="8" rx="1"/>'),
  sizeMedium: s('<rect x="6" y="6" width="12" height="12" rx="1.2"/>'),
  sizeLarge: s('<rect x="4" y="4" width="16" height="16" rx="1.5"/>'),
  printed: s('<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M8 15l3-4 2.5 3 1.5-2 2 3"/><circle cx="9" cy="9.5" r="1"/>'),
};

export function glyph(name: string): string {
  const own = OWN[name];
  return own ? `<span class="ui-icon" aria-hidden="true">${own}</span>` : icon(name);
}
