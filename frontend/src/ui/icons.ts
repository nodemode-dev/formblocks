import { ICON_SET, s, type IconName } from './icon-set';

export type { IconName };

export const ICONS: Record<string, string> = {
  ...ICON_SET,
  pointer: s('<path d="M6 3.8l12.2 9.6-5.6.7 3.2 5.8-2.3 1.2-3.1-5.8L6 19z"/>'),
  corner: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10 6h8v8z"/></svg>',
  tipTowards: s('<path d="M12 20.5l6-7h-3.2v-10H9.2v10H6z"/>'),
  nudgeUp: s('<path d="M12 3.5l5 6H7z"/><path d="M7 12.6h10"/><rect x="5.5" y="15.5" width="13" height="5" rx="0.8"/>'),
  nudgeDown: s('<path d="M12 20.5l5-6H7z"/><path d="M7 11.4h10"/><rect x="5.5" y="3.5" width="13" height="5" rx="0.8"/>'),
  touch: s('<path d="M9.5 13.5V6a1.6 1.6 0 0 1 3.2 0v5.2l4.4.9a2 2 0 0 1 1.6 2.2l-.6 3.6a3 3 0 0 1-3 2.6h-2.6a3.5 3.5 0 0 1-2.8-1.4L6 14.6a1.4 1.4 0 0 1 2-1.9z"/><path d="M6.6 8.3a4.6 4.6 0 1 1 9 0"/>'),
};

export function icon(name: IconName | (string & {})): string {
  const svg = ICONS[name] ?? ICONS.info;
  return `<span class="ui-icon" aria-hidden="true">${svg}</span>`;
}
