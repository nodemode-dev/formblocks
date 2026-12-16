import { Dialog } from '../dialogs';
import { el, setAttr, setText } from '../dom';
import { WORDS } from './strings';

const T = WORDS.folders;
const MOST = 80;

class FolderName extends Dialog {
  private readonly input = el<HTMLInputElement>(`<input class="ui-input" type="text" spellcheck="false" autocomplete="off" maxlength="${MOST}">`);
  private readonly ok = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="button"></button>');
  private settle: ((name: string | null) => void) | null = null;

  constructor() {
    super(T.newTitle);
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${T.cancel}</button>`);
    setAttr(this.input, 'placeholder', T.namePlaceholder);
    setAttr(this.input, 'aria-label', T.nameLabel);
    this.body.append(this.input);
    this.foot.append(cancel, this.ok);
    cancel.addEventListener('click', () => this.close());
    this.ok.addEventListener('click', () => this.finish());
    this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.finish(); } });
  }

  ask(renaming: boolean, value: string): Promise<string | null> {
    this.setTitle(renaming ? T.renameTitle : T.newTitle);
    setText(this.ok, renaming ? T.rename : T.create);
    this.input.value = value;
    this.settle?.(null);
    return new Promise((resolve) => {
      this.settle = resolve;
      this.open(this.input);
      this.input.select();
    });
  }

  private finish(): void {
    const name = this.input.value.split(/\s+/).filter(Boolean).join(' ');
    if (!name) { this.input.focus(); return; }
    const settle = this.settle;
    this.settle = null;
    super.close();
    settle?.(name);
  }

  override close(): void {
    const settle = this.settle;
    this.settle = null;
    super.close();
    settle?.(null);
  }
}

let asker: FolderName | null = null;

export function askFolderName(renaming: boolean, value = ''): Promise<string | null> {
  asker ??= new FolderName();
  return asker.ask(renaming, value);
}
