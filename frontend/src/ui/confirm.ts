import { api } from '../io/api';
import { baseName } from '../io/recent';
import { Dialog } from './dialogs';
import { el, setText } from './dom';
import { noticeError } from './notice';
import { S, fill } from './strings';

const T = S.files;
const NAMED = 3;

class ConfirmDialog extends Dialog {
  private readonly text = el<HTMLParagraphElement>('<p class="ui-dialog-text"></p>');
  private readonly cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
  private readonly go = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="button"></button>');
  private settle: ((yes: boolean) => void) | null = null;

  constructor() {
    super('');
    this.body.append(this.text);
    this.foot.append(this.cancel, this.go);
    this.cancel.addEventListener('click', () => this.close());
    this.go.addEventListener('click', () => this.pick(true));
  }

  ask(title: string, text: string, button: string): Promise<boolean> {
    this.settle?.(false);
    this.scrim.parentElement?.append(this.scrim);
    this.setTitle(title);
    setText(this.text, text);
    setText(this.go, button);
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

let dialog: ConfirmDialog | null = null;

/** One question over whatever is open, with Cancel first. */
export function confirm(title: string, text: string, button: string): Promise<boolean> {
  dialog ??= new ConfirmDialog();
  return dialog.ask(title, text, button);
}

/** Whether files may be written at paths typed into FormBlocks' own boxes: nothing is there yet, or the person agrees to
 * replace it. The system's own window has asked already. */
export async function mayReplace(...paths: string[]): Promise<boolean> {
  try {
    const { there } = await api.filesThere(paths);
    if (!there.length) return true;
    const names = there.slice(0, NAMED).map(baseName).join(', ');
    return await confirm(T.replaceTitle, fill(T.replaceText, { name: there.length > NAMED ? `${names}, ...` : names }), T.replace);
  } catch (err) {
    noticeError(err);
    return false;
  }
}

/** Shows a box for a path again, with what was typed, until its file is free or may be replaced; null when given up. */
export async function freePath(box: (value: string) => Promise<string | null>, value: string, ending: RegExp, add: string): Promise<string | null> {
  for (let typed = await box(value); typed; typed = await box(typed)) {
    const path = ending.test(typed) ? typed : `${typed}${add}`;
    if (await mayReplace(path)) return path;
  }
  return null;
}
