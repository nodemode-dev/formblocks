import { commands, type WindowCommand } from './commands';
import { anyDialogOpen } from './dialogs';
import { arranged, menuAreas, type Row } from './menu-order';
import { S } from './strings';

const NAMES: Record<string, string> = { Mod: 'CmdOrCtrl', Alt: 'Alt', Shift: 'Shift', Plus: 'Plus', '=': '=', '-': '-', '[': '[', ']': ']', ',': ',', '.': '.', '/': '/', ';': ';', "'": "'", '\\': '\\', '`': '`', Delete: 'Delete', Backspace: 'Backspace', Escape: 'Escape', Enter: 'Enter', Tab: 'Tab', Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown' };

export function accelerator(combo: string | undefined): string | null {
  if (!combo) return null;
  const parts = combo.endsWith('++') ? [...combo.slice(0, -2).split('+'), 'Plus'] : combo.split('+');
  const key = parts[parts.length - 1] ?? '';
  const fkey = /^F([1-9]|1[0-2])$/.test(key);
  if (!fkey && !parts.some((p) => p === 'Mod' || p === 'Alt')) return null;
  const out: string[] = [];
  for (const p of parts) {
    if (NAMES[p]) out.push(NAMES[p]);
    else if (/^[A-Za-z0-9]$/.test(p)) out.push(p.toUpperCase());
    else if (/^F([1-9]|1[0-2])$/.test(p)) out.push(p);
    else return null;
  }
  return out.join('+');
}

const TEXT_EDIT: Record<string, 'Undo' | 'Redo' | 'Cut' | 'Copy' | 'Paste' | 'SelectAll'> = { 'edit.undo': 'Undo', 'edit.redo': 'Redo', 'edit.cut': 'Cut', 'edit.copy': 'Copy', 'edit.paste': 'Paste', 'select.all': 'SelectAll' };

function typing(): boolean {
  const a = document.activeElement;
  return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || (a instanceof HTMLElement && a.isContentEditable);
}

type Api = typeof import('@tauri-apps/api/menu');
type Live = { setEnabled(on: boolean): Promise<void>; setChecked?(on: boolean): Promise<void> };

export const isMacDesktop = (): boolean => '__TAURI_INTERNALS__' in window && /Mac/.test(navigator.platform);

export class NativeMenus {
  private items: Array<{ id: string; item: Live }> = [];
  private building = false;
  private again = false;
  private stateTimer = 0;
  private textMode = false;
  private shape = '';

  constructor() {
    for (const ev of ['pointerup', 'keyup'] as const) window.addEventListener(ev, () => { if (this.items.length) this.refresh(); }, { passive: true });
    const focus = (): void => { window.setTimeout(() => { if (this.items.length && typing() !== this.textMode) void this.build().catch(() => undefined); }, 0); };
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', focus);
    window.addEventListener('focus', () => { if (this.items.length) void this.build().catch(() => undefined); });
    commands.onKeys(() => { void this.build().catch(() => undefined); });
  }

  private signature(): string {
    const line = (c: WindowCommand): string[] => [c.id, c.title, c.keys ?? ''];
    return JSON.stringify(menuAreas().map((a) => arranged(a).map((r) => (r.kind === 'command' ? line(r.cmd) : r.kind === 'fold' ? [r.id, r.name, r.rows.map(line)] : r.id))));
  }

  async build(): Promise<void> {
    if (this.building) { this.again = true; return; }
    this.building = true;
    try {
      const api: Api = await import('@tauri-apps/api/menu');
      const textMode = typing();
      const items: typeof this.items = [];
      const sep = (): Promise<unknown> => api.PredefinedMenuItem.new({ item: 'Separator' });
      const make = async (cmd: WindowCommand): Promise<unknown> => {
        if (textMode && TEXT_EDIT[cmd.id]) return api.PredefinedMenuItem.new({ item: TEXT_EDIT[cmd.id], text: cmd.title });
        const acc = accelerator(cmd.keys);
        const opts = { text: cmd.title, enabled: !anyDialogOpen() && commands.enabled(cmd), action: () => { if (anyDialogOpen()) return; commands.run(cmd.id); this.refresh(); } };
        let item: Live;
        if (cmd.checked) {
          const copts = { ...opts, checked: !!cmd.checked() };
          try { item = await api.CheckMenuItem.new(acc ? { ...copts, accelerator: acc } : copts); } catch { item = await api.CheckMenuItem.new(copts); }
        } else {
          try { item = await api.MenuItem.new(acc ? { ...opts, accelerator: acc } : opts); } catch { item = await api.MenuItem.new(opts); }
        }
        items.push({ id: cmd.id, item });
        return item;
      };
      const place = async (row: Row): Promise<unknown> => {
        if (row.kind === 'rule') return sep();
        if (row.kind === 'command') return row.cmd.id === 'prefs.open' ? null : make(row.cmd);
        return api.Submenu.new({ text: row.name, items: await Promise.all(row.rows.map(make)) as never[] });
      };
      const prefs = commands.get('prefs.open');
      const top: unknown[] = [await api.Submenu.new({ text: S.app, items: [
        await api.PredefinedMenuItem.new({ item: { About: { name: S.app, copyright: 'Copyright 2026 NodeAgentc, Inc.', license: 'Apache-2.0' } }, text: `${S.native.about} ${S.app}` }),
        await sep(),
        ...(prefs ? [await make(prefs)] : []),
        await sep(),
        await api.PredefinedMenuItem.new({ item: 'Services' }),
        await sep(),
        await api.PredefinedMenuItem.new({ item: 'Hide' }),
        await api.PredefinedMenuItem.new({ item: 'HideOthers' }),
        await api.PredefinedMenuItem.new({ item: 'ShowAll' }),
        await sep(),
        await api.PredefinedMenuItem.new({ item: 'Quit' }),
      ] as never[] })];
      let help: { setAsHelpMenuForNSApp(): Promise<void> } | null = null;
      for (const area of menuAreas()) {
        const list = (await Promise.all(arranged(area).map(place))).filter(Boolean);
        if (area === S.group.window) {
          const win = await api.Submenu.new({ text: area, items: [
            await api.PredefinedMenuItem.new({ item: 'Minimize' }),
            await api.PredefinedMenuItem.new({ item: 'Maximize' }),
            await api.PredefinedMenuItem.new({ item: 'Fullscreen' }),
            await sep(),
            ...list,
            await sep(),
            await api.PredefinedMenuItem.new({ item: 'BringAllToFront' }),
          ] as never[] });
          void win.setAsWindowsMenuForNSApp().catch(() => undefined);
          top.push(win);
          continue;
        }
        if (!list.length) continue;
        const sub = await api.Submenu.new({ text: area, items: list as never[] });
        if (area === S.group.help) help = sub;
        top.push(sub);
      }
      const menu = await api.Menu.new({ items: top as never[] });
      await menu.setAsAppMenu();
      if (help) void help.setAsHelpMenuForNSApp().catch(() => undefined);
      this.items = items;
      this.textMode = textMode;
      this.shape = this.signature();
      document.documentElement.classList.add('has-native-menus');
    } finally {
      this.building = false;
      if (this.again) { this.again = false; void this.build().catch(() => undefined); }
    }
  }

  refresh(): void {
    if (this.stateTimer || !this.items.length) return;
    this.stateTimer = window.setTimeout(() => {
      this.stateTimer = 0;
      if (this.signature() !== this.shape || typing() !== this.textMode) { void this.build().catch(() => undefined); return; }
      const modal = anyDialogOpen();
      for (const { id, item } of this.items) {
        const cmd = commands.get(id);
        if (!cmd) continue;
        void item.setEnabled(!modal && commands.enabled(cmd)).catch(() => undefined);
        if (cmd.checked && item.setChecked) void item.setChecked(!!cmd.checked()).catch(() => undefined);
      }
    }, 150);
  }
}
