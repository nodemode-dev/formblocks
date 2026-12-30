import { setAttr, setClass, setText } from '../dom';
import { glyph } from './glyphs';
import { WORDS } from './strings';
import type { Hit } from './types';
import './tile.css';

export const PART_DRAG_TYPE = 'application/x-formblocks-part';

export interface TileLook { favourite: boolean; pinned: boolean; recentList: boolean; hidden: boolean; active: boolean; hiddenList: boolean }

let made = 0;

export function createTile(): HTMLElement {
  made += 1;
  const node = document.createElement('div');
  node.className = 'pp-tile';
  node.id = `pp-tile-${made}`;
  node.setAttribute('role', 'option');
  node.setAttribute('aria-selected', 'false');
  node.draggable = true;
  node.innerHTML = `<div class="pp-thumb"><span class="pp-thumb-num"></span><img alt="" draggable="false"></div>`
    + `<div class="pp-num"></div><div class="pp-desc"></div>`
    + `<button type="button" class="pp-tile-btn pp-star" tabindex="-1">${glyph('star')}</button>`
    + `<button type="button" class="pp-tile-btn pp-pin" tabindex="-1" hidden>${glyph('pin')}</button>`
    + `<button type="button" class="pp-tile-btn pp-hide" tabindex="-1">${glyph('eyeOff')}</button>`;
  return node;
}

export function fillTile(node: HTMLElement, hit: Hit | null, look: TileLook): void {
  const name = hit?.name ?? '';
  const waiting = hit === null;
  const missing = hit?.missing === true;
  const desc = missing ? WORDS.parts.notInLibrary : hit?.movedTo ? WORDS.parts.movedTo(hit.movedTo) : hit?.description ?? '';
  setText(node.querySelector('.pp-thumb-num'), name);
  setText(node.querySelector('.pp-num'), name);
  setText(node.querySelector('.pp-desc'), desc);
  setClass(node, 'is-waiting', waiting);
  setClass(node, 'is-missing', missing);
  setClass(node, 'is-favourite', look.favourite);
  setClass(node, 'is-active', look.active);
  setAttr(node, 'aria-selected', look.active ? 'true' : 'false');
  setAttr(node, 'aria-disabled', missing || waiting ? 'true' : 'false');
  setAttr(node, 'aria-label', name ? `${name}, ${desc}` : WORDS.state.loading);
  setAttr(node, 'title', name ? `${name} · ${desc}` : '');
  node.dataset.part = name;
  const star = node.querySelector<HTMLButtonElement>('.pp-star');
  if (star) {
    const label = look.favourite ? WORDS.parts.unstar : WORDS.parts.star;
    setAttr(star, 'aria-label', label);
    setAttr(star, 'title', label);
    setAttr(star, 'aria-pressed', look.favourite ? 'true' : 'false');
  }
  setClass(node, 'is-pinned', look.pinned);
  const pin = node.querySelector<HTMLButtonElement>('.pp-pin');
  if (pin) {
    const label = look.pinned ? WORDS.parts.unpin : WORDS.parts.pin;
    if (pin.hidden === (look.recentList && !missing)) pin.hidden = !(look.recentList && !missing);
    setAttr(pin, 'aria-label', label);
    setAttr(pin, 'title', label);
    setAttr(pin, 'aria-pressed', look.pinned ? 'true' : 'false');
  }
  const hide = node.querySelector<HTMLButtonElement>('.pp-hide');
  if (hide) {
    const restoring = look.hiddenList || look.hidden;
    const label = restoring ? WORDS.parts.restore : WORDS.parts.hide;
    setAttr(hide, 'aria-label', label);
    setAttr(hide, 'title', label);
    const want = restoring ? 'eye' : 'eyeOff';
    if (hide.dataset.glyph !== want) {
      hide.dataset.glyph = want;
      hide.innerHTML = glyph(want);
    }
  }
  setAttr(node, 'draggable', waiting || missing ? 'false' : 'true');
}
