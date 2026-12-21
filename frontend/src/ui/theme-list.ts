export interface ThemeEntry { id: string; label: string; light?: boolean }

export const FAMILY_THEMES: ThemeEntry[] = [
  { id: 'form-dark', label: 'FORM-DARK' },
  { id: 'studio', label: 'Studio Dark' },
  { id: 'nodemode-dark', label: 'NodeMode Dark' },
  { id: 'light', label: 'Light', light: true },
  { id: 'github-dark', label: 'GitHub Dark' },
  { id: 'midnight', label: 'Midnight Blue' },
  { id: 'forest', label: 'Forest' },
  { id: 'ember', label: 'Ember' },
  { id: 'violet', label: 'Violet Haze' },
  { id: 'slate', label: 'Slate' },
  { id: 'mono', label: 'Mono Ink' },
  { id: 'sand', label: 'Sand (light)', light: true },
  { id: 'ocean', label: 'Deep Ocean' },
  { id: 'rose', label: 'Rose Noir' },
  { id: 'terminal', label: 'Terminal Green' },
  { id: 'contrast', label: 'High Contrast' },
  { id: 'amoled', label: 'AMOLED Black' },
  { id: 'paper', label: 'Paper (light)', light: true },
  { id: 'mist', label: 'Mist (light)', light: true },
  { id: 'sage', label: 'Sage (light)', light: true },
  { id: 'blossom', label: 'Blossom (light)', light: true },
  { id: 'graphite', label: 'Graphite' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'fjord', label: 'Fjord' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'cocoa', label: 'Cocoa' },
];

export const MORE_LOOKS: ThemeEntry[] = [
  { id: 'dark', label: 'FormBlocks Dark' },
];

export const THEMES: ThemeEntry[] = [...FAMILY_THEMES, ...MORE_LOOKS];

export const DEFAULT_THEME = 'form-dark';
export const DEFAULT_ACCENT = '#ffa040';
export const CLASSIC = 'classic';
export const CLASSIC_HEX = { dark: '#9a7bd8', light: '#7a5cc0' } as const;

export const ACCENTS: Array<[string, string]> = [
  [DEFAULT_ACCENT, 'FormBlocks orange'],
  [CLASSIC, 'Classic violet'],
  ['#4a90e2', 'Blue'],
  ['#2bb3a3', 'Teal'],
  ['#3fb950', 'Green'],
  ['#e8c547', 'Yellow'],
  ['#e85d5d', 'Red'],
  ['#e85d9c', 'Pink'],
];

export const isTheme = (id: string): boolean => THEMES.some((t) => t.id === id);
export const isLight = (id: string): boolean => THEMES.some((t) => t.id === id && t.light === true);
export const isAccent = (value: string): boolean => value === CLASSIC || /^#[0-9a-f]{6}$/i.test(value);

export function accentHex(accent: string, theme: string): string {
  if (accent !== CLASSIC) return accent;
  return isLight(theme) ? CLASSIC_HEX.light : CLASSIC_HEX.dark;
}

export function accentInk(hex: string): '#000000' | '#ffffff' {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return '#ffffff';
  const lin = (c: number): number => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return (lum + 0.05) / 0.05 >= 1.05 / (lum + 0.05) ? '#000000' : '#ffffff';
}
