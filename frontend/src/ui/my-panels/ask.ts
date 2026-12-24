import { Dialog } from '../dialogs';
import { el, setAttr, setHidden, setText } from '../dom';
import { S } from '../strings';

export interface Ask { title: string; label: string; button: string; value?: string; note?: string; most?: number; warn?: (value: string) => string }

class AskDialog extends Dialog {
  private readonly text = el('<p class="ui-dialog-text"></p>');
  private readonly field = el<HTMLInputElement>('<input class="ui-input mp-ask" type="text" spellcheck="false" autocomplete="off">');
  private readonly warn = el('<p class="ui-note mp-ask-warn" role="status"></p>');
  private readonly ok = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="button"></button>');
  private settle: ((v: string | null) => void) | null = null;
  private asked: Ask | null = null;

  constructor() {
    super('');
    const no = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    no.addEventListener('click', () => this.close());
    this.ok.addEventListener('click', () => this.finish());
    this.field.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.finish(); } });
    this.field.addEventListener('input', () => this.paint());
    this.body.append(this.text, this.field, this.warn);
    this.foot.append(no, this.ok);
  }

  ask(o: Ask): Promise<string | null> {
    this.asked = o;
    this.scrim.parentElement?.append(this.scrim);
    this.setTitle(o.title);
    setText(this.text, o.note ?? '');
    setHidden(this.text, !o.note);
    setText(this.ok, o.button);
    setAttr(this.field, 'aria-label', o.label);
    setAttr(this.field, 'placeholder', o.label);
    this.field.maxLength = o.most ?? 4096;
    this.field.value = o.value ?? '';
    this.paint();
    return new Promise((done) => {
      this.settle = done;
      this.open(this.field);
      this.field.select();
    });
  }

  private paint(): void {
    this.ok.disabled = !this.field.value.trim();
    setText(this.warn, this.asked?.warn?.(this.field.value.trim()) ?? '');
    setHidden(this.warn, !this.asked?.warn);
  }

  private finish(): void {
    const v = this.field.value.trim();
    if (!v) return;
    const done = this.settle;
    this.settle = null;
    super.close();
    done?.(v);
  }

  override close(): void {
    const done = this.settle;
    this.settle = null;
    super.close();
    done?.(null);
  }
}

let dialog: AskDialog | null = null;

export function askText(o: Ask): Promise<string | null> {
  dialog ??= new AskDialog();
  return dialog.ask(o);
}
