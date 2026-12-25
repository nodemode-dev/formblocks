import { askOpen, askSave, savedAt, setWindowTitle } from '../io/dialog';
import { baseName as fileName, recentFiles, type Recent } from '../io/recent';
import { commands, keyLabel, type WindowCommand } from './commands';
import { Dialog } from './dialogs';
import { docStore } from './doc-store';
import { el, patchList, q, setAttr, setClass, setHidden, setText, setTitle } from './dom';
import { icon } from './icons';
import { MB } from './mobile-strings';
import { notice, noticeAction, noticeError } from './notice';
import { api, ApiError, type RunAnswer } from '../io/api';
import { runCommand, tellRefusal } from './run';
import { onShellMounted } from './shell';
import { S, fill } from './strings';
import { UX } from './ux-strings';

const T = S.files;
const OPEN_FILTERS = [{ name: T.filterModels, extensions: ['fblk', 'ldr', 'mpd', 'dat'] }];
const SAVE_FILTERS = [{ name: T.filterProject, extensions: ['fblk'] }, { name: T.filterLdraw, extensions: ['ldr', 'mpd'] }];

const RECENT_WAIT_MS = 1500;

const baseName = (path: string | null): string => (path ? fileName(path) : S.untitled);

export const untitledFor = (tab: string | undefined): string => (!tab || tab === '1' ? S.untitled : fill(S.doctabs.untitledN, { n: tab }));

export const docTitle = (): string => (docStore.state.path ? fileName(docStore.state.path) : untitledFor(docStore.state.tab));

class PathDialog extends Dialog {
  private readonly input = el<HTMLInputElement>(`<input class="ui-input ui-path-input" type="text" spellcheck="false" autocomplete="off">`);
  private readonly note = el<HTMLParagraphElement>('<p class="ui-note"></p>');
  private readonly recentHead = el(`<div class="ui-path-head">${T.recent}</div>`);
  private readonly recent = el('<div class="ui-path-recent"></div>');
  private readonly ok = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="button"></button>');
  private settle: ((path: string | null) => void) | null = null;

  constructor() {
    super(T.openTitle);
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    this.body.append(this.note, this.input, this.recentHead, this.recent);
    this.foot.append(cancel, this.ok);
    cancel.addEventListener('click', () => this.close());
    this.ok.addEventListener('click', () => this.finish());
    this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.finish(); } });
    this.recent.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-path-row');
      if (row?.dataset.key) { this.input.value = row.dataset.key; this.finish(); }
    });
  }

  ask(mode: 'open' | 'save', value: string): Promise<string | null> {
    this.setTitle(mode === 'open' ? T.openTitle : T.saveTitle);
    setText(this.note, mode === 'open' ? T.openNote : T.saveNote);
    setText(this.ok, mode === 'open' ? T.open : T.save);
    setAttr(this.input, 'placeholder', mode === 'open' ? T.openPlaceholder : T.savePlaceholder);
    setAttr(this.input, 'aria-label', mode === 'open' ? T.openTitle : T.saveTitle);
    this.input.value = value;
    setHidden(this.recentHead, true);
    setHidden(this.recent, true);
    this.settle?.(null);
    return new Promise((resolve) => {
      this.settle = resolve;
      setClass(this.scrim, 'is-pending', mode === 'open');
      this.open(this.input);
      this.input.select();
      if (mode !== 'open') return;
      let shown = false;
      const listed = recentFiles().then((list) => { if (!shown && this.settle === resolve) this.fillRecent(list); }, () => undefined);
      void Promise.race([listed, new Promise((r) => { window.setTimeout(r, RECENT_WAIT_MS); })]).then(() => {
        shown = true;
        setClass(this.scrim, 'is-pending', false);
      });
    });
  }

  private fillRecent(list: Recent[]): void {
    patchList<Recent>(this.recent, list, {
      key: (r) => r.path,
      create: () => el('<button class="ui-path-row" type="button"><span class="ui-path-name"></span><span class="ui-path-full"></span></button>'),
      update: (node, r) => {
        setText(q(node, '.ui-path-name'), baseName(r.path));
        setText(q(node, '.ui-path-full'), r.path);
        setTitle(node, r.exists ? r.path : fill(T.gone, { path: r.path }));
        (node as HTMLButtonElement).disabled = !r.exists;
      },
    });
    setHidden(this.recentHead, list.length === 0);
    setHidden(this.recent, list.length === 0);
  }

  private finish(): void {
    const path = this.input.value.trim();
    if (!path) { this.input.focus(); return; }
    const settle = this.settle;
    this.settle = null;
    super.close();
    settle?.(path);
  }

  override close(): void {
    const settle = this.settle;
    this.settle = null;
    super.close();
    settle?.(null);
  }
}

type Choice = 'save' | 'discard' | 'cancel';

class UnsavedDialog extends Dialog {
  private readonly text = el<HTMLParagraphElement>('<p class="ui-dialog-text"></p>');
  private settle: ((c: Choice) => void) | null = null;

  constructor() {
    super(T.unsavedTitle);
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    const discard = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.discard}</button>`);
    const save = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.save}</button>`);
    this.body.append(this.text);
    this.foot.append(cancel, discard, save);
    cancel.addEventListener('click', () => this.close());
    discard.addEventListener('click', () => this.pick('discard'));
    save.addEventListener('click', () => this.pick('save'));
  }

  ask(name: string): Promise<Choice> {
    setText(this.text, fill(T.unsavedText, { name }));
    this.settle?.('cancel');
    return new Promise((resolve) => {
      this.settle = resolve;
      this.open(this.foot.lastElementChild as HTMLElement);
    });
  }

  private pick(c: Choice): void {
    const settle = this.settle;
    this.settle = null;
    super.close();
    settle?.(c);
  }

  override close(): void { this.pick('cancel'); }
}

let pathDialog: PathDialog | null = null;
let unsavedDialog: UnsavedDialog | null = null;

async function choosePath(mode: 'open' | 'save', suggested: string): Promise<string | null> {
  const asked = mode === 'open' ? await askOpen(T.openTitle, OPEN_FILTERS, suggested || undefined) : await askSave(T.saveTitle, SAVE_FILTERS, suggested || undefined, true);
  if (asked.kind === 'path') return asked.path;
  if (asked.kind === 'cancelled') return null;
  pathDialog ??= new PathDialog();
  return pathDialog.ask(mode, suggested);
}

function suggestedSave(): string {
  const path = docStore.state.path;
  return path ? path.replace(/\.(ldr|mpd|dat)$/i, '.fblk') : '';
}

export async function saveAs(): Promise<boolean> {
  let path = await choosePath('save', suggestedSave());
  if (!path) return false;
  if (!/\.(fblk|ldr|mpd)$/i.test(path)) path = `${path}.fblk`;
  return (await runCommand('model.save_as', { path })) && arrived(path);
}

/** A saved model reaches the place the person chose, and the notice says where that is. */
async function arrived(path: string): Promise<boolean> {
  try {
    const name = await savedAt(path);
    if (name) notice(fill(T.saved, { name }), 'ok');
    else noticeAction(fill(MB.kept, { name: baseName(path) }), { label: T.cmdSaveAs.title, run: () => { void saveAs(); } });
    return true;
  } catch (err) {
    noticeError(err);
    return false;
  }
}

export async function save(): Promise<boolean> {
  const s = docStore.state;
  if (s.path && s.kind === 'fblk') {
    const ok = await runCommand('model.save');
    return ok ? arrived(s.path) : saveAs();
  }
  return saveAs();
}

export async function settled(): Promise<boolean> {
  if (!docStore.state.dirty) return true;
  unsavedDialog ??= new UnsavedDialog();
  const choice = await unsavedDialog.ask(docTitle());
  if (choice === 'cancel') return false;
  if (choice === 'save') return save();
  return true;
}

export const blankTab = (): boolean => !docStore.state.dirty && !docStore.state.path && docStore.allSubmodels().every((s) => s.steps.every((st) => st.placements.length === 0));

async function freshTab(): Promise<boolean> {
  if (blankTab()) return true;
  return runCommand('tabs.new');
}

export async function newModel(): Promise<void> {
  if (blankTab()) { await runCommand('model.new', { discard: true }); return; }
  await runCommand('tabs.new');
}

interface Held { id: string; path: string | null; dirty: boolean; active: boolean }

/** The open tab that already has this file, the shown one first. */
async function tabHolding(path: string): Promise<Held | null> {
  try {
    const held = ((await api.run('tabs.list', {})).result as { tabs: Held[] }).tabs.filter((t) => t.path === path);
    return held.find((t) => t.active) ?? held[0] ?? null;
  } catch {
    return null;
  }
}

export async function openModel(path?: string): Promise<void> {
  const chosen = path ?? (await choosePath('open', ''));
  if (!chosen) return;
  const already = await tabHolding(chosen);
  if (already && !already.active) { await runCommand('tabs.switch', { id: already.id }); return; }
  if (already?.dirty) return;
  if (!already && !(await freshTab())) return;
  const answer = await openAsking(chosen);
  if (answer) notice(...openedSay(baseName(chosen), answer.result as Opened));
}

const LARGE = /holds ([\d,]+) part lines, more than the [\d,]+ that open quickly/;

class LargeDialog extends Dialog {
  private readonly text = el<HTMLParagraphElement>('<p class="ui-dialog-text"></p>');
  private readonly cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
  private settle: ((yes: boolean) => void) | null = null;

  constructor() {
    super(T.largeTitle);
    const go = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${T.openAnyway}</button>`);
    this.body.append(this.text);
    this.foot.append(this.cancel, go);
    this.cancel.addEventListener('click', () => this.close());
    go.addEventListener('click', () => this.pick(true));
  }

  ask(name: string, count: string): Promise<boolean> {
    setText(this.text, fill(T.largeText, { name, count }));
    this.settle?.(false);
    return new Promise((resolve) => {
      this.settle = resolve;
      this.open(this.cancel);
    });
  }

  private pick(yes: boolean): void {
    const settle = this.settle;
    this.settle = null;
    super.close();
    settle?.(yes);
  }

  override close(): void { this.pick(false); }
}

let largeDialog: LargeDialog | null = null;

async function openAsking(path: string): Promise<RunAnswer | null> {
  try {
    return await api.run('model.open', { path, discard: true });
  } catch (err) {
    const found = err instanceof ApiError ? LARGE.exec(err.message) : null;
    if (!found) { tellRefusal('model.open', err); return null; }
    largeDialog ??= new LargeDialog();
    if (!(await largeDialog.ask(baseName(path), found[1] ?? ''))) return null;
    notice(fill(T.openingLarge, { name: baseName(path) }), 'info');
    try {
      return await api.runLong('model.open', { path, discard: true, large: true });
    } catch (again) {
      tellRefusal('model.open', again);
      return null;
    }
  }
}

interface Opened { encoding?: string; issueCount?: number; issues?: string[] }

function openedSay(name: string, r: Opened): [string, 'ok' | 'info'] {
  const n = r.issueCount ?? 0;
  if (n > 0) {
    const count = n === 1 ? T.lineOne : fill(T.lineMany, { n });
    return [fill(T.openedIssues, { name, count, first: r.issues?.[0] ?? '' }), 'info'];
  }
  if (r.encoding && r.encoding !== 'utf-8') return [fill(T.openedOldText, { name }), 'info'];
  return [fill(T.opened, { name }), 'ok'];
}

const F = S.group.file;
const cmd = (id: string, words: { title: string; summary: string }, ic: string, keys: string, run: () => void): WindowCommand =>
  ({ id, title: words.title, summary: words.summary, icon: ic, group: F, keys, run });

commands.add(
  cmd('file.new', T.cmdNew, 'fileNew', 'Mod+N', () => { void newModel(); }),
  cmd('file.open', T.cmdOpen, 'open', 'Mod+O', () => { void openModel(); }),
  cmd('file.save', T.cmdSave, 'save', 'Mod+S', () => { void save(); }),
  cmd('file.saveAs', T.cmdSaveAs, 'saveAs', 'Mod+Shift+S', () => { void saveAs(); }),
);

function button(id: string, name: string): HTMLButtonElement {
  const c = commands.get(id);
  const b = el<HTMLButtonElement>(`<button class="ui-top-btn is-file" type="button" data-cmd="${id}">${icon(c?.icon ?? 'info')}<span class="ui-top-name">${name}</span></button>`);
  b.title = c ? `${c.title} · ${keyLabel(c.keys)}` : id;
  b.setAttribute('aria-label', c?.title ?? id);
  return b;
}

onShellMounted(({ hosts }) => {
  hosts.fileTools.append(button('file.new', UX.top.fresh), button('file.open', T.open), button('file.save', T.save));
  const name = q(hosts.docName, '.ui-docname-text');
  const dot = q(hosts.docName, '.ui-docname-dot');
  let lastTitle = '';
  const paint = (): void => {
    const s = docStore.state;
    const file = docTitle();
    setText(name, file);
    setTitle(hosts.docName, s.path ?? T.notSaved);
    setHidden(dot, !s.dirty);
    const title = `${s.dirty ? '* ' : ''}${file} · ${S.app}`;
    if (title !== lastTitle) { lastTitle = title; void setWindowTitle(title); }
  };
  docStore.onChange(paint);
  paint();
});
