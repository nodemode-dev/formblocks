import { LOOK_EVENT } from './app-look';
import { q, setAttr } from './dom';
import { onShellMounted } from './shell';

const PHONE = 600;
const SMALL = 1100;
const LEVELS = ['', 'name', 'name brand', 'name brand labels', 'name brand labels share', 'name brand labels share files', 'name brand labels share files small', 'name brand labels share files foot'];
const CENTRE_LEVELS = 3;
const SMALL_LEVEL = 6;
const FOOT_LEVEL = 7;

interface Sizes { pad: number; gap: number; mark: number; brand: number; menu: number; name: number; files: number; bare: number; keep: number; share: number; stop: number; full: number; small: number }

onShellMounted(({ hosts }) => {
  const { root, topbar } = hosts;
  const part = (sel: string): HTMLElement | null => topbar.querySelector<HTMLElement>(sel);
  const wide = (sel: string): number => part(sel)?.offsetWidth ?? 0;
  let sizes: Sizes | null = null;

  const measure = (): Sizes => {
    setAttr(root, 'data-tight', '');
    const css = getComputedStyle(topbar);
    const gap = parseFloat(css.columnGap) || 0;
    const files = hosts.fileTools.offsetWidth;
    setAttr(root, 'data-tight', 'labels');
    const bare = hosts.fileTools.offsetWidth;
    setAttr(root, 'data-tight', 'labels files');
    const keep = hosts.fileTools.offsetWidth;
    setAttr(root, 'data-tight', '');
    const share = wide('.ui-share-btn');
    setAttr(root, 'data-tight', 'share');
    const shareBare = wide('.ui-share-btn');
    setAttr(root, 'data-tight', '');
    const switcher = part('.ui-wsw');
    const labels = switcher ? Array.from(switcher.querySelectorAll<HTMLElement>('.ui-wsw-name')) : [];
    const widths = labels.map((l) => l.scrollWidth);
    const label = Math.ceil(Math.max(0, ...widths));
    const names = widths.reduce((a, b) => a + b, 0);
    const spare = parseFloat(getComputedStyle(switcher?.querySelector('.ui-wsw-btn') ?? topbar).columnGap) || 0;
    root.style.setProperty('--ui-wsw-name-w', `${label}px`);
    const fill = q(topbar, '.ui-topbar-fill');
    const stop = (Array.from(part('.ui-topbar-stop')?.children ?? []) as HTMLElement[]).filter((n) => n !== fill && n.offsetWidth > 0);
    const full = switcher?.offsetWidth ?? 0;
    return {
      pad: (parseFloat(css.paddingLeft) || 0) + (parseFloat(css.paddingRight) || 0),
      gap,
      mark: wide('.ui-mark') + (parseFloat(getComputedStyle(part('.ui-topbar-start') ?? topbar).paddingLeft) || 0),
      brand: wide('.ui-brand'),
      menu: hosts.menubar.scrollWidth,
      name: parseFloat(getComputedStyle(hosts.docName).minWidth) || 0,
      files,
      bare,
      keep,
      share: share - shareBare,
      stop: stop.reduce((sum, n) => sum + n.offsetWidth + gap, 0) + (fill.childElementCount ? (parseFloat(getComputedStyle(fill).minWidth) || 0) + gap : 0),
      full,
      small: full - names + label - spare * Math.max(0, labels.length - 1),
    };
  };

  const fit = (): void => {
    const box = topbar.clientWidth;
    if (!box) return;
    sizes ??= measure();
    const s = sizes;
    const has = (level: number, word: string): boolean => (LEVELS[level] ?? '').split(' ').includes(word);
    const small = window.innerWidth < SMALL;
    const start = (level: number): number => [
      s.mark,
      has(level, 'brand') ? 0 : s.brand,
      s.menu,
      has(level, 'name') ? 0 : s.name,
      has(level, 'files') ? s.keep : has(level, 'labels') ? s.bare : s.files,
    ].reduce((sum, w) => (w ? sum + w + s.gap : sum), 0);
    const middle = (level: number): number => (has(level, 'foot') ? 0 : small || has(level, 'small') ? s.small : s.full);
    const stop = (level: number): number => s.stop - (has(level, 'share') ? s.share : 0);
    const fits = (level: number): boolean => s.pad + start(level) + middle(level) + stop(level) <= box;
    const centred = (level: number): boolean => s.pad + 2 * Math.max(start(level), stop(level)) + middle(level) <= box;
    const phone = document.documentElement.dataset.form === 'phone' || window.innerWidth < PHONE;
    let level = 0;
    if (phone) level = FOOT_LEVEL;
    else while (level < CENTRE_LEVELS - 1 && !centred(level)) level++;
    while (level < LEVELS.length - 1 && !fits(level)) level++;
    const words = new Set((LEVELS[level] ?? '').split(' ').filter(Boolean));
    if (small && level < SMALL_LEVEL) words.add('small');
    if (phone || !fits(level)) words.add('theme');
    if (!fits(level)) words.add('slide');
    setAttr(root, 'data-tight', [...words].join(' '));
  };

  const again = (): void => {
    sizes = null;
    fit();
  };
  new ResizeObserver(fit).observe(topbar);
  window.addEventListener('form-platform', () => requestAnimationFrame(again));
  document.addEventListener(LOOK_EVENT, again);
  document.fonts?.ready.then(again).catch(() => undefined);
  queueMicrotask(again);
});
