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
  enabled?(): boolean;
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
  if (isMac ? e.metaKey : e.ctrlKey) parts.push('Mod');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(keyName(e));
  return parts.join('+');
}

const LABEL: Record<string, string> = { ...S.keys, Mod: isMac ? S.keyMod.mac : S.keyMod.other, Alt: isMac ? S.keyAlt.mac : S.keyAlt.other };

export function keyLabel(keys: string | undefined): string {
  if (!keys) return '';
  return keys.split('+').map((k) => LABEL[k] ?? k).join('+');
}

export class Commands {
  private readonly list: WindowCommand[] = [];

  add(...cmds: WindowCommand[]): void {
    for (const c of cmds) {
      const at = this.list.findIndex((x) => x.id === c.id);
      if (at >= 0) this.list[at] = c;
      else this.list.push(c);
    }
  }

  all(): WindowCommand[] { return this.list; }

  get(id: string): WindowCommand | undefined { return this.list.find((c) => c.id === id); }

  enabled(c: WindowCommand): boolean { return c.enabled ? c.enabled() : true; }

  forCombo(combo: string): WindowCommand | undefined { return this.list.find((c) => !c.native && (c.keys === combo || c.also?.includes(combo))); }

  run(id: string): boolean {
    const c = this.get(id);
    if (!c || !this.enabled(c)) return false;
    c.run();
    return true;
  }
}

export const commands = new Commands();
