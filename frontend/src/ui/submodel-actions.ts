import { commands } from './commands';
import { Dialog } from './dialogs';
import { docStore } from './doc-store';
import { el, setText } from './dom';
import { notice } from './notice';
import { runCommand } from './run';
import { S, fill, plural } from './strings';
import { SM } from './submodel-strings';

interface Ask { dialog: Dialog; field: HTMLInputElement; note: HTMLElement; ok: HTMLButtonElement; done: (name: string) => void }
interface Confirm { dialog: Dialog; text: HTMLElement; yes: HTMLButtonElement; name: string }

let ask: Ask | null = null;
let confirm: Confirm | null = null;

function askName(title: string, button: string, hint: string, initial: string, done: (name: string) => void): void {
  if (!ask) {
    const dialog = new Dialog(title, 'name');
    const label = el(`<label class="ui-name-field"><span class="ui-note"></span><input class="ui-input" type="text" maxlength="200" spellcheck="false" autocomplete="off" aria-label="${SM.newName}"></label>`);
    const field = label.querySelector('input') as HTMLInputElement;
    const note = label.querySelector('.ui-note') as HTMLElement;
    const no = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${SM.cancel}</button>`);
    const ok = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="button"></button>');
    dialog.body.append(label);
    dialog.foot.append(no, ok);
    const box: Ask = { dialog, field, note, ok, done: () => undefined };
    const go = (): void => {
      const name = field.value.trim();
      if (!name) { field.focus(); return; }
      dialog.close();
      box.done(name);
    };
    no.addEventListener('click', () => dialog.close());
    ok.addEventListener('click', go);
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    ask = box;
  }
  ask.dialog.setTitle(title);
  setText(ask.ok, button);
  setText(ask.note, hint);
  ask.field.value = initial;
  ask.done = done;
  ask.dialog.open(ask.field);
  ask.field.select();
}

function nextName(): string {
  const taken = new Set(docStore.allSubmodels().map((s) => s.name.toLowerCase()));
  for (let n = 1; ; n++) {
    const name = `${SM.base} ${n}`;
    if (!taken.has(`${name}.ldr`.toLowerCase()) && !taken.has(name.toLowerCase())) return name;
  }
}

export function packSelection(): void {
  const ids = docStore.state.selection.slice();
  if (!ids.length) { notice(SM.noSelection); return; }
  askName(SM.pack.title, SM.packButton, fill(SM.packHint, { n: plural(ids.length, S.status.part, S.status.parts) }), nextName(), (name) => {
    void runCommand('submodel.create', { ids, name });
  });
}

export function renameSubmodel(name: string): void {
  const sub = docStore.byName(name);
  if (!sub || sub.main) return;
  askName(SM.rename, SM.renameButton, SM.renameHint, sub.name.replace(/\.ldr$/i, ''), (next) => {
    if (next !== sub.name && `${next}.ldr` !== sub.name) void runCommand('submodel.rename', { name: sub.name, new_name: next });
  });
}

const selectedUse = (): string | null => {
  const ids = docStore.state.selection;
  const one = ids.length === 1 ? docStore.placements.get(ids[0] ?? '') : undefined;
  return one?.use ? one.id : null;
};

export function unpack(id: string): void { void runCommand('submodel.dissolve', { id }); }

export function makeIndependent(id: string): void { void runCommand('submodel.independent', { id }); }

export function deleteSubmodel(name: string): void {
  const sub = docStore.byName(name);
  if (!sub || sub.main) return;
  if (!sub.uses) { void runCommand('submodel.delete', { name: sub.name }); return; }
  if (!confirm) {
    const dialog = new Dialog(SM.delSub);
    const text = el('<p class="ui-note"></p>');
    const no = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${SM.cancel}</button>`);
    const yes = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${SM.delYes}</button>`);
    dialog.body.append(text);
    dialog.foot.append(no, yes);
    const box: Confirm = { dialog, text, yes, name: '' };
    no.addEventListener('click', () => dialog.close());
    yes.addEventListener('click', () => { dialog.close(); void runCommand('submodel.delete', { name: box.name, with_uses: true }); });
    confirm = box;
  }
  const uses = plural(sub.uses, S.tree.useWord, S.tree.usesWord);
  confirm.name = sub.name;
  confirm.dialog.setTitle(fill(SM.delAsk, { name: sub.title || sub.name, n: uses }));
  setText(confirm.text, fill(SM.delWhy, { name: sub.title || sub.name, n: uses }));
  confirm.dialog.open(confirm.yes);
}

commands.add(
  { id: 'submodel.pack', title: SM.pack.title, summary: SM.pack.summary, icon: 'submodel', group: S.group.model, keys: 'Mod+G', run: packSelection, enabled: () => docStore.state.selection.length > 0 },
  { id: 'submodel.unpack', title: SM.unpack.title, summary: SM.unpack.summary, icon: 'submodel', group: S.group.model, keys: 'Mod+Shift+G', run: () => { const id = selectedUse(); if (id) unpack(id); }, enabled: () => selectedUse() !== null },
);
