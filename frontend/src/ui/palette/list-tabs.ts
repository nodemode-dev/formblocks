import { setAttr, setClass } from '../dom';
import { WORDS } from './strings';
import './list-tabs.css';

export type ListName = 'categories' | 'favourites' | 'recent' | 'build' | 'hidden';

const ORDER: ListName[] = ['categories', 'favourites', 'recent', 'build', 'hidden'];

export class ListTabs {
  readonly node: HTMLElement;
  private current: ListName = 'categories';
  private readonly tabs = new Map<ListName, HTMLButtonElement>();

  constructor(private readonly pick: (name: ListName) => void) {
    this.node = document.createElement('div');
    this.node.className = 'pp-tabs';
    this.node.setAttribute('role', 'tablist');
    this.node.setAttribute('aria-label', WORDS.parts.lists);
    for (const name of ORDER) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'pp-tab';
      tab.setAttribute('role', 'tab');
      tab.dataset.list = name;
      tab.textContent = WORDS.parts[name];
      tab.addEventListener('click', () => this.choose(name));
      this.tabs.set(name, tab);
      this.node.appendChild(tab);
    }
    this.node.addEventListener('keydown', this.onKey);
    this.mark();
  }

  value(): ListName {
    return this.current;
  }

  set(name: ListName): void {
    this.current = name;
    this.mark();
  }

  showHidden(on: boolean): void {
    const tab = this.tabs.get('hidden');
    if (tab) setClass(tab, 'is-absent', !on);
    if (tab) setAttr(tab, 'aria-hidden', on ? 'false' : 'true');
    if (tab) tab.tabIndex = on && this.current === 'hidden' ? 0 : -1;
  }

  private choose(name: ListName): void {
    if (this.tabs.get(name)?.classList.contains('is-absent')) return;
    const changed = name !== this.current;
    this.set(name);
    if (changed) this.pick(name);
  }

  private mark(): void {
    for (const [name, tab] of this.tabs) {
      const on = name === this.current;
      setAttr(tab, 'aria-selected', on ? 'true' : 'false');
      setClass(tab, 'is-on', on);
      tab.tabIndex = on ? 0 : -1;
    }
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const shown = ORDER.filter((n) => !this.tabs.get(n)?.classList.contains('is-absent'));
    const at = shown.indexOf(this.current);
    const next = shown[(at + (event.key === 'ArrowRight' ? 1 : shown.length - 1)) % shown.length];
    if (!next) return;
    this.choose(next);
    this.tabs.get(next)?.focus();
  };
}
