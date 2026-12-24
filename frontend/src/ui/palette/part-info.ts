import { setAttr, setText } from '../dom';
import { Latest } from './latest';
import type { PartDetails } from './part-details';
import { UX } from '../ux-strings';
import { WORDS } from './strings';
import './part-info.css';

export class PartInfoLine {
  readonly node: HTMLElement;
  private readonly head: HTMLElement;
  private readonly where: HTMLElement;
  private readonly credit: HTMLElement;
  private readonly latest = new Latest();
  private shown = '';

  constructor(private readonly details: PartDetails) {
    this.node = document.createElement('div');
    this.node.className = 'pp-info';
    this.node.setAttribute('aria-live', 'polite');
    this.head = this.line('pp-info-head');
    this.where = this.line('pp-info-where');
    this.credit = this.line('pp-info-credit');
    this.clear();
  }

  show(name: string): void {
    if (!name) {
      this.clear();
      return;
    }
    if (name === this.shown) return;
    this.shown = name;
    const ticket = this.latest.begin();
    this.write(this.head, name);
    this.write(this.where, WORDS.parts.infoLoading);
    this.write(this.credit, '');
    this.details.read(name).then((info) => {
      if (!this.latest.current(ticket)) return;
      if (!info) {
        this.write(this.head, `${name} · ${WORDS.parts.notInLibrary}`);
        this.write(this.where, '');
        return;
      }
      const moved = info.follows ? ` · ${WORDS.parts.movedTo(info.follows)}` : '';
      this.write(this.head, `${info.description} · ${info.name || name}${moved}`);
      const keywords = info.keywords.length ? ` · ${WORDS.parts.infoKeywords}: ${info.keywords.join(', ')}` : '';
      this.write(this.where, `${WORDS.parts.infoCategory}: ${info.category}${keywords}`);
      const credit = [info.author && `${WORDS.parts.infoAuthor}: ${info.author}`, info.licence].filter(Boolean).join(' · ');
      this.write(this.credit, credit);
    }, () => {
      if (this.latest.current(ticket)) this.write(this.where, WORDS.state.failed);
    });
  }

  clear(): void {
    this.latest.drop();
    this.shown = '';
    this.write(this.head, UX.parts.next);
    this.write(this.where, UX.parts.keep);
    this.write(this.credit, '');
  }

  private line(cls: string): HTMLElement {
    const node = document.createElement('div');
    node.className = `pp-info-line ${cls}`;
    this.node.appendChild(node);
    return node;
  }

  private write(node: HTMLElement, text: string): void {
    setText(node, text);
    setAttr(node, 'title', text);
  }
}
