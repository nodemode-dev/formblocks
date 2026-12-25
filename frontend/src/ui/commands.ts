import { isMac } from './dom';
import { S } from './strings';

export interface WindowCommand {
  id: string;
  title: string;
  summary: string;
  icon: string;
  group: string;
  keys?: string;
  also?: string[];
  native?: boolean;
  listed?(): boolean;
  enabled?(): boolean;
  checked?(): boolean;
  run(): void;
}

function keyName(e: KeyboardEvent): string {
  if (e.key === ' ') return 'Space';
  if (/^Digit\d$/.test(e.code) && (e.altKey || e.shiftKey)) return e.code.slice(5);
  if (/^Key[A-Z]$/.test(e.code) && e.altKey) return e.code.slice(3);
  if (e.key === '<' && e.code === 'Comma') return ',';
  if (e.key === '>' && e.code === 'Period') return '.';
  return e.key.length === 1 ? e.key.toUpperCase() : e.key;
}

export function comboOf(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (isMac ? e.ctrlKey : e.metaKey) parts.push('Other');
  if (isMac ? e.metaKey : e.ctrlKey) parts.push('Mod');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey && e.key !== '?') parts.push('Shift');
  parts.push(keyName(e));
  return parts.join('+');
}

const MODS = ['Mod', 'Alt', 'Shift'];
const ORDER = isMac ? ['Alt', 'Shift', 'Mod'] : MODS;
const LABEL: Record<string, string> = { ...S.keys, ...(isMac ? S.keysMac : {}), Mod: isMac ? S.keyMod.mac : S.keyMod.other, Alt: isMac ? S.keyAlt.mac : S.keyAlt.other };
const SPOKEN: Record<string, string> = { ...LABEL, Mod: isMac ? S.keySpoken.mac.mod : S.keySpoken.other.mod, Alt: isMac ? S.keySpoken.mac.alt : S.keySpoken.other.alt };

function written(keys: string, words: Record<string, string>): string {
  const parts = keys.split(/\+(?!$)/);
  const key = parts.filter((k) => !MODS.includes(k));
  return [...ORDER.filter((m) => parts.includes(m)), ...key].map((k) => words[k] ?? k).join('+');
}

export function keyLabel(keys: string | undefined): string {
  return keys ? written(keys, LABEL) : '';
}

export function keySpoken(keys: string | undefined): string {
  return keys ? written(keys, SPOKEN) : '';
}

const SYSTEM_KEYS = new Set(['Mod+Q', 'Mod+W', 'Mod+H', 'Mod+Alt+H', 'Mod+M', 'Mod+Tab', 'Mod+`', 'Mod+Space', 'Mod+Shift+3', 'Mod+Shift+4', 'Mod+Shift+5']);

export const systemKey = (combo: string): boolean => SYSTEM_KEYS.has(combo);

function withoutSystemKeys(c: WindowCommand): WindowCommand {
  const taken = [c.keys, ...(c.also ?? [])].filter((k): k is string => !!k && systemKey(k));
  if (!taken.length) return c;
  console.warn(`${c.id} cannot have ${taken.join(', ')}: the system keeps it.`);
  const also = c.also?.filter((k) => !systemKey(k));
  const keys = c.keys && !systemKey(c.keys) ? c.keys : undefined;
  return { ...c, keys, also };
}

export type KeyMap = Record<string, string[]>;

export const chordsOf = (c: WindowCommand): string[] => [c.keys, ...(c.also ?? [])].filter((k): k is string => !!k);

export class Commands {
  private readonly list: WindowCommand[] = [];
  private readonly firsts = new Map<string, string[]>();
  private changed: KeyMap = {};
  private readonly keyWatchers = new Set<() => void>();
  private readonly runWatchers = new Set<(id: string) => void>();

  add(...cmds: WindowCommand[]): void {
    for (const given of cmds) {
      const c = withoutSystemKeys(given);
      this.firsts.set(c.id, chordsOf(c));
      const own = this.changed[c.id];
      if (own) this.give(c, own);
      const at = this.list.findIndex((x) => x.id === c.id);
      if (at >= 0) this.list[at] = c;
      else this.list.push(c);
    }
  }

  remove(id: string): void {
    const at = this.list.findIndex((c) => c.id === id);
    if (at < 0) return;
    this.list.splice(at, 1);
    this.firsts.delete(id);
  }

  firstKeys(id: string): string[] { return this.firsts.get(id) ?? []; }

  changedKeys(): KeyMap { return this.changed; }

  holder(combo: string): WindowCommand | undefined { return this.list.find((c) => chordsOf(c).includes(combo)); }

  setKeys(map: KeyMap): void {
    if (JSON.stringify(map) === JSON.stringify(this.changed)) return;
    this.changed = map;
    for (const c of this.list) this.give(c, map[c.id] ?? this.firstKeys(c.id));
    for (const fn of this.keyWatchers) fn();
  }

  onKeys(fn: () => void): () => void {
    this.keyWatchers.add(fn);
    return () => { this.keyWatchers.delete(fn); };
  }

  private give(c: WindowCommand, chords: string[]): void {
    const [first, ...rest] = chords.filter((k) => !systemKey(k));
    if (first) c.keys = first;
    else delete c.keys;
    if (rest.length) c.also = rest;
    else delete c.also;
  }

  all(): WindowCommand[] { return this.list; }

  get(id: string): WindowCommand | undefined { return this.list.find((c) => c.id === id); }

  enabled(c: WindowCommand): boolean { return c.enabled ? c.enabled() : true; }

  forCombo(combo: string): WindowCommand | undefined { return this.list.find((c) => !c.native && (c.keys === combo || c.also?.includes(combo))); }

  run(id: string): boolean {
    const c = this.get(id);
    if (!c || !this.enabled(c)) return false;
    c.run();
    for (const fn of this.runWatchers) fn(id);
    return true;
  }

  onRun(fn: (id: string) => void): () => void {
    this.runWatchers.add(fn);
    return () => { this.runWatchers.delete(fn); };
  }
}

export const commands = new Commands();
