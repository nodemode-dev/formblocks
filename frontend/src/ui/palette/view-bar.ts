import { setAttr, setClass, setText } from '../dom';
import { roving, settleRoving } from '../roving';
import { glyph } from './glyphs';
import { WORDS } from './strings';
import './view-bar.css';

export type ThumbSize = 'small' | 'medium' | 'large';

export interface ViewBarHooks {
  back(): void;
  hidden(): void;
  restoreAll(): void;
  favourites(from: HTMLButtonElement): void;
  printed(on: boolean): void;
  undo(): void;
  shows(from: HTMLButtonElement): void;
  size(size: ThumbSize): void;
}

const SIZES: ThumbSize[] = ['small', 'medium', 'large'];
const SIZE_GLYPH: Record<ThumbSize, string> = { small: 'sizeSmall', medium: 'sizeMedium', large: 'sizeLarge' };

export class ViewBar {
  readonly node: HTMLElement;
  private readonly backBtn: HTMLButtonElement;
  private readonly label: HTMLElement;
  private readonly hiddenBtn: HTMLButtonElement;
  private readonly restoreBtn: HTMLButtonElement;
  private readonly favBtn: HTMLButtonElement;
  private readonly printedBtn: HTMLButtonElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly showBtn: HTMLButtonElement;
  private readonly sizeBtns = new Map<ThumbSize, HTMLButtonElement>();

  constructor(hooks: ViewBarHooks) {
    this.node = document.createElement('div');
    this.node.className = 'pp-bar';
    this.backBtn = this.button(glyph('prev'), WORDS.parts.back, 'pp-bar-back');
    this.backBtn.addEventListener('click', () => hooks.back());
    this.label = document.createElement('div');
    this.label.className = 'pp-bar-label';
    this.hiddenBtn = this.button(glyph('eyeOff'), WORDS.parts.hidden, 'pp-bar-hidden');
    this.hiddenBtn.addEventListener('click', () => hooks.hidden());
    this.restoreBtn = this.button(glyph('eye'), WORDS.parts.restoreAll, 'pp-bar-restore');
    this.restoreBtn.addEventListener('click', () => hooks.restoreAll());
    this.favBtn = this.button(glyph('folder'), WORDS.folders.menu, 'pp-bar-fav');
    this.favBtn.setAttribute('aria-haspopup', 'menu');
    this.favBtn.addEventListener('click', () => hooks.favourites(this.favBtn));
    this.printedBtn = this.button(glyph('printed'), WORDS.parts.printed, 'pp-bar-printed');
    this.printedBtn.addEventListener('click', () => {
      const on = this.printedBtn.getAttribute('aria-pressed') !== 'true';
      this.setPrinted(on);
      hooks.printed(on);
    });
    this.undoBtn = this.button(glyph('undo'), WORDS.parts.undoNone, 'pp-bar-undo');
    this.undoBtn.addEventListener('click', () => hooks.undo());
    this.undoBtn.disabled = true;
    this.showBtn = this.button(glyph('more'), WORDS.parts.shows, 'pp-bar-shows');
    this.showBtn.setAttribute('aria-haspopup', 'menu');
    this.showBtn.addEventListener('click', () => hooks.shows(this.showBtn));
    const sizes = document.createElement('div');
    sizes.className = 'pp-bar-sizes';
    sizes.setAttribute('role', 'radiogroup');
    sizes.setAttribute('aria-label', WORDS.parts.size);
    for (const size of SIZES) {
      const btn = this.button(glyph(SIZE_GLYPH[size]), WORDS.parts.sizes[size], 'pp-bar-size');
      btn.setAttribute('role', 'radio');
      btn.addEventListener('click', () => {
        this.setSize(size);
        hooks.size(size);
      });
      this.sizeBtns.set(size, btn);
      sizes.appendChild(btn);
    }
    roving(sizes, () => [...this.sizeBtns.values()], (btn) => btn.click(), false);
    this.node.append(this.backBtn, this.label, this.undoBtn, this.restoreBtn, this.hiddenBtn, this.favBtn, this.printedBtn, sizes, this.showBtn);
  }

  setUndo(label: string | null): void {
    if (this.undoBtn.disabled !== (label === null)) this.undoBtn.disabled = label === null;
    const text = label ?? WORDS.parts.undoNone;
    setAttr(this.undoBtn, 'title', text);
    setAttr(this.undoBtn, 'aria-label', text);
  }

  setHidden(some: boolean, on: boolean): void {
    setClass(this.hiddenBtn, 'is-absent', !some);
    setClass(this.hiddenBtn, 'is-on', on);
    setAttr(this.hiddenBtn, 'aria-pressed', String(on));
  }

  setFavourites(on: boolean): void {
    setClass(this.favBtn, 'is-absent', !on);
    this.favBtn.tabIndex = on ? 0 : -1;
    setAttr(this.favBtn, 'aria-hidden', on ? 'false' : 'true');
  }

  setBack(on: boolean): void {
    setClass(this.backBtn, 'is-absent', !on);
    this.backBtn.tabIndex = on ? 0 : -1;
    setAttr(this.backBtn, 'aria-hidden', on ? 'false' : 'true');
  }

  setLabel(text: string): void {
    setText(this.label, text);
    setAttr(this.label, 'title', text);
  }

  setRestore(on: boolean): void {
    setClass(this.restoreBtn, 'is-absent', !on);
    this.restoreBtn.tabIndex = on ? 0 : -1;
    setAttr(this.restoreBtn, 'aria-hidden', on ? 'false' : 'true');
  }

  setPrinted(on: boolean): void {
    setAttr(this.printedBtn, 'aria-pressed', on ? 'true' : 'false');
    setClass(this.printedBtn, 'is-on', on);
    const label = on ? WORDS.parts.printed : WORDS.parts.printedOff;
    setAttr(this.printedBtn, 'title', label);
  }

  setSize(size: ThumbSize): void {
    for (const [name, btn] of this.sizeBtns) {
      setAttr(btn, 'aria-checked', name === size ? 'true' : 'false');
      setClass(btn, 'is-on', name === size);
    }
    settleRoving([...this.sizeBtns.values()], this.sizeBtns.get(size));
  }

  private button(svg: string, label: string, cls: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ui-icon-btn pp-bar-btn ${cls}`;
    btn.innerHTML = svg;
    btn.setAttribute('aria-label', label);
    btn.title = label;
    return btn;
  }
}
