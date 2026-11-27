import { setAttr, setHidden, setText } from '../dom';
import './state-box.css';

export interface StateWords { title: string; note: string; tone?: 'quiet' | 'busy' | 'warn' }

export class StateBox {
  readonly node: HTMLElement;
  private readonly title: HTMLElement;
  private readonly note: HTMLElement;

  constructor() {
    this.node = document.createElement('div');
    this.node.className = 'pal-state';
    this.node.setAttribute('role', 'status');
    this.node.hidden = true;
    this.title = document.createElement('div');
    this.title.className = 'pal-state-title';
    this.note = document.createElement('div');
    this.note.className = 'pal-state-note';
    this.node.append(this.title, this.note);
  }

  show(words: StateWords | null): void {
    setHidden(this.node, words === null);
    if (!words) return;
    setText(this.title, words.title);
    setText(this.note, words.note);
    setAttr(this.node, 'data-tone', words.tone ?? 'quiet');
  }
}
