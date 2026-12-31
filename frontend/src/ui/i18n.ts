import { LANG_NAMES, LANG_PARENT, RTL_LANGS, isLang, matchLang, type Lang } from './i18n/langs';

export type { Lang } from './i18n/langs';

type Table = Record<string, string>;
const files = import.meta.glob<{ table: Table }>(['./i18n/*.ts', '!./i18n/langs.ts']);
/** The words of the family's shared windows, in the languages the other apps have them in already; this app's own table goes first. */
const shared = import.meta.glob<Table>('./i18n/shared/*.json', { import: 'default' });
/** This app's words since 0.40.0. */
const more = import.meta.glob<Table>('./i18n/more/*.json', { import: 'default' });
const tables = new Map<Lang, Table>([['en', {}]]);
const KEY = 'formblocks.language';
let current: Lang = 'en';

/** The language codes with their own names, for the picker in Preferences. */
export const languages = (): ReadonlyArray<readonly [Lang, string]> => LANG_NAMES;

export const language = (): Lang => current;

/** The language saved in Preferences, or the device's language when it has a table, or English. */
export function chosenLanguage(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (isLang(v)) return v;
  } catch { /* storage closed: fall through to the device language */ }
  for (const tag of typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language]) {
    const hit = tag ? matchLang(tag) : null;
    if (hit) return hit;
  }
  return 'en';
}

/** Saves the language for the next start. The running window stays as it is, so nothing unsaved is lost to a reload. */
export function saveLanguage(l: Lang): void {
  try { localStorage.setItem(KEY, l); } catch { /* storage closed: the choice lasts for this window only */ }
}

async function load(l: Lang): Promise<void> {
  for (const code of [LANG_PARENT[l], l]) {
    if (!code || tables.has(code)) continue;
    const file = files[`./i18n/${code}.ts`];
    const [own, theirs, later] = await Promise.all([file?.(), shared[`./i18n/shared/${code}.json`]?.(), more[`./i18n/more/${code}.json`]?.()]);
    tables.set(code, { ...theirs, ...later, ...own?.table });
  }
}

/** The text for `english` in the current language: its own table, then its parent's, then English. A trailing "..." or
 *  ":" is set aside before the lookup and put back after, so "Choose Zip..." and "Choose Zip" share one entry. */
export function t(english: string): string {
  if (current === 'en') return english;
  const look = (k: string): string | undefined => tables.get(current)?.[k] ?? (LANG_PARENT[current] ? tables.get(LANG_PARENT[current] as Lang)?.[k] : undefined);
  const whole = look(english);
  if (whole !== undefined) return whole;
  const tail = english.endsWith('...') ? '...' : english.endsWith(':') ? ':' : '';
  if (!tail) return english;
  const base = look(english.slice(0, -tail.length));
  return base === undefined ? english : `${base}${tail}`;
}

/** The engine's own things, such as animation types and manual styles, with their names and descriptions translated. What
 *  `theirs` picks out was named by the person and stays as it is. */
export const translated = <T extends { name: string; description?: string }>(list: readonly T[], theirs: (x: T) => boolean = () => false): T[] =>
  list.map((x) => (theirs(x) ? x : { ...x, name: t(x.name), ...(x.description === undefined ? {} : { description: t(x.description) }) }));

/** Every string inside `strings` (nested objects and arrays) replaced in place by its translation. Run once at start,
 *  before any module reads the strings, so each part of the interface is built in the chosen language. */
export function translateStrings(strings: object): void {
  if (current === 'en') return;
  const seen = new Set<object>();
  const visit = (o: Record<string | number, unknown>): void => {
    if (seen.has(o)) return;
    seen.add(o);
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (typeof v === 'string') {
        const next = t(v);
        if (next !== v) { try { o[k] = next; } catch { /* a frozen object keeps its English */ } }
      } else if (v && typeof v === 'object') visit(v as Record<string | number, unknown>);
    }
  };
  visit(strings as Record<string | number, unknown>);
}

/** At start, before the interface is built: the chosen language's table loaded and made current (English on failure). */
export async function startLanguage(): Promise<void> {
  const l = chosenLanguage();
  if (l === 'en') return;
  try { await load(l); } catch { return; }
  current = l;
  document.documentElement.lang = l;
  document.documentElement.dir = RTL_LANGS.has(l) ? 'rtl' : 'ltr';
}

/* The page translator: interface text not taken from the string files (labels written into markup, tooltips built in
 * place) is translated where it lands, by exact match on the English. It runs from a MutationObserver, whose callbacks
 * run before the browser paints, so English is never shown first. Text the person owns is never touched: inputs, text
 * areas, editable text, the 3D view, and anything inside [data-no-i18n] (model, part and file names). */
const ATTRS = ['title', 'aria-label', 'placeholder'] as const;
const SKIP = 'textarea, input, select option[data-no-i18n], script, style, canvas, [contenteditable], [data-no-i18n], .xterm, .fb-view-gl';
const SKIP_ATTR = 'script, style, [contenteditable], [data-no-i18n], .xterm';
let observer: MutationObserver | null = null;

const known = (text: string): boolean => text.length <= 400 && t(text) !== text;

function translateText(node: Text): void {
  const raw = node.data;
  const trimmed = raw.trim();
  if (!trimmed || !known(trimmed)) return;
  const e = node.parentElement;
  if (!e || e.closest(SKIP)) return;
  node.data = raw.replace(trimmed, t(trimmed));
}

function translateAttrs(el: Element): void {
  if (el.closest(SKIP_ATTR)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v !== null && known(v)) el.setAttribute(a, t(v));
  }
}

function walk(root: Node): void {
  if (root instanceof Text) { translateText(root); return; }
  if (!(root instanceof Element)) return;
  translateAttrs(root);
  if (root.closest(SKIP)) return;
  const it = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      if (!(n instanceof Element) || !n.matches(SKIP)) return NodeFilter.FILTER_ACCEPT;
      translateAttrs(n);
      return NodeFilter.FILTER_REJECT;
    },
  });
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n instanceof Text) translateText(n);
    else if (n instanceof Element) translateAttrs(n);
  }
}

const watch = (): void => observer?.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });

/** Starts the page translator; idle in English. */
export function startPageTranslator(): void {
  if (current === 'en' || observer || typeof MutationObserver === 'undefined') return;
  observer = new MutationObserver((records) => {
    observer?.disconnect();
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach((n) => walk(n));
      else if (r.type === 'characterData' && r.target instanceof Text) translateText(r.target);
      else if (r.type === 'attributes' && r.target instanceof Element) translateAttrs(r.target);
    }
    watch();
  });
  walk(document.body);
  watch();
}
