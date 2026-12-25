import { setClass } from '../dom';
import { glyph } from './glyphs';
import { UX } from '../ux-strings';
import { WORDS } from './strings';
import './search-box.css';

export interface SearchHooks {
  input(text: string): void;
  down(): void;
  enter(): void;
}

export class SearchBox {
  readonly node: HTMLElement;
  readonly field: HTMLInputElement;
  private readonly clearBtn: HTMLButtonElement;

  constructor(private readonly hooks: SearchHooks) {
    this.node = document.createElement('div');
    this.node.className = 'pp-search';
    this.node.innerHTML = `<span class="pp-search-icon">${glyph('search')}</span>`
      + `<input class="ui-input pp-search-field" type="search" spellcheck="false" autocomplete="off">`
      + `<button type="button" class="ui-icon-btn pp-search-clear">${glyph('close')}</button>`;
    this.field = this.node.querySelector('input') as HTMLInputElement;
    this.field.placeholder = UX.parts.search;
    this.field.setAttribute('aria-label', WORDS.parts.search);
    this.field.title = WORDS.parts.searchHint;
    this.field.maxLength = 200;
    this.clearBtn = this.node.querySelector('button') as HTMLButtonElement;
    this.clearBtn.setAttribute('aria-label', WORDS.parts.clear);
    this.clearBtn.title = WORDS.parts.clear;
    this.clearBtn.tabIndex = -1;
    this.field.addEventListener('input', this.onInput);
    this.field.addEventListener('keydown', this.onKey);
    this.clearBtn.addEventListener('click', () => {
      this.set('');
      this.hooks.input('');
      this.field.focus();
    });
    this.mark();
  }

  text(): string {
    return this.field.value;
  }

  set(text: string): void {
    if (this.field.value !== text) this.field.value = text;
    this.mark();
  }

  focus(): void {
    this.field.focus({ preventScroll: true });
    this.field.select();
  }

  private mark(): void {
    setClass(this.node, 'has-text', this.field.value !== '');
  }

  private readonly onInput = (): void => {
    this.mark();
    this.hooks.input(this.field.value);
  };

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.hooks.down();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.hooks.enter();
    } else if (event.key === 'Escape' && this.field.value) {
      event.preventDefault();
      event.stopPropagation();
      this.set('');
      this.hooks.input('');
    }
  };
}
