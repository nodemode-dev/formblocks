import { setAttr, setClass, setText } from '../dom';
import { glyph } from './glyphs';
import type { Folder } from './prefs';
import { WORDS } from './strings';
import './folder-head.css';

const T = WORDS.folders;

export type Row = { kind: 'folder'; folder: Folder; count: number } | { kind: 'root'; count: number } | { kind: 'part'; name: string; folder: string | null };

let made = 0;

export function createHead(): HTMLElement {
  made += 1;
  const node = document.createElement('div');
  node.className = 'pp-fold';
  node.id = `pp-fold-${made}`;
  node.setAttribute('role', 'option');
  node.setAttribute('aria-selected', 'false');
  node.innerHTML = `<span class="pp-fold-chev"></span><span class="pp-fold-icon">${glyph('folder')}</span>`
    + `<span class="pp-fold-name"></span><span class="pp-fold-count"></span>`
    + `<button type="button" class="pp-fold-btn" tabindex="-1">${glyph('menu')}</button>`;
  return node;
}

export function fillHead(node: HTMLElement, row: Row, active: boolean, drop: boolean): void {
  const folder = row.kind === 'folder' ? row.folder : null;
  const open = folder ? folder.open : true;
  const name = folder ? folder.name : T.root;
  setText(node.querySelector('.pp-fold-name'), name);
  setText(node.querySelector('.pp-fold-count'), row.kind === 'part' ? '' : String(row.count));
  const chev = node.querySelector<HTMLElement>('.pp-fold-chev');
  const want = folder ? (open ? 'chevronDown' : 'chevronRight') : '';
  if (chev && chev.dataset.glyph !== want) {
    chev.dataset.glyph = want;
    chev.innerHTML = want ? glyph(want) : '';
  }
  node.dataset.folder = folder ? folder.id : '';
  setClass(node, 'is-root', !folder);
  setClass(node, 'is-active', active);
  setClass(node, 'is-drop', drop);
  setAttr(node, 'aria-selected', active ? 'true' : 'false');
  const count = row.kind === 'part' ? 0 : row.count;
  setAttr(node, 'aria-label', folder ? T.head(name, count, open) : T.rootHead(count));
  setAttr(node, 'title', folder ? T.toggle(name, open) : T.keysHint);
  setAttr(node, 'draggable', folder ? 'true' : 'false');
  if (folder) setAttr(node, 'aria-expanded', open ? 'true' : 'false');
  else node.removeAttribute('aria-expanded');
  const btn = node.querySelector<HTMLButtonElement>('.pp-fold-btn');
  if (btn) {
    if (btn.hidden !== !folder) btn.hidden = !folder;
    setAttr(btn, 'aria-label', T.actions(name));
    setAttr(btn, 'title', T.actions(name));
  }
}
