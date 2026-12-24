import { platformName, savesFolder } from './android';
import { Dialog } from './dialogs';
import { el, q, setHidden, setText, store, stored } from './dom';
import { MB } from './mobile-strings';
import { S, fill } from './strings';
import '../styles/picture.css';
import '../styles/save-ask.css';

export type SavePlace = 'sheet' | 'folder';
export interface SaveKind { name: string; extensions: string[] }
export interface SaveChoice { place: SavePlace; ext: string }

const KEY = 'formblocks.savePlace';
const PLACES: SavePlace[] = ['sheet', 'folder'];

export function savePlace(): SavePlace | null {
  const kept = stored(KEY);
  return kept === 'sheet' || kept === 'folder' ? kept : null;
}

export const keepSavePlace = (place: SavePlace): void => store(KEY, place);

const placeText = (place: SavePlace): string => (place === 'sheet' ? MB.sheet : fill(MB.folder, { folder: savesFolder() }));

export function savePlaceSelect(): HTMLSelectElement {
  const s = el<HTMLSelectElement>('<select class="ui-input"></select>');
  s.setAttribute('aria-label', MB.prefLabel);
  for (const place of PLACES) {
    const o = document.createElement('option');
    o.value = place;
    o.textContent = placeText(place);
    s.append(o);
  }
  const paint = (): void => { s.value = savePlace() ?? 'sheet'; };
  paint();
  s.addEventListener('pointerdown', paint);
  s.addEventListener('focus', paint);
  s.addEventListener('change', () => keepSavePlace(s.value as SavePlace));
  return s;
}

class SaveAsk extends Dialog {
  private readonly kinds = el('<div class="ui-pic-row" role="radiogroup"><span class="ui-pic-label"></span><div class="ui-pic-choices"></div></div>');
  private readonly places = el('<div class="ui-save-places" role="radiogroup"></div>');
  private readonly next = el<HTMLButtonElement>('<button class="ui-btn ui-btn-primary" type="button"></button>');
  private settle: ((choice: SaveChoice | null) => void) | null = null;

  constructor() {
    super(MB.title, 'save-ask');
    setText(q(this.kinds, '.ui-pic-label'), MB.kind);
    this.kinds.setAttribute('aria-label', MB.kind);
    this.places.setAttribute('aria-label', MB.place);
    const words = { system: platformName() };
    for (const place of PLACES) {
      const card = el(`<label class="ui-save-place"><input type="radio" name="save-place" value="${place}"><span class="ui-save-face"><span class="ui-save-name"></span><span class="ui-note"></span></span></label>`);
      setText(q(card, '.ui-save-name'), placeText(place));
      setText(q(card, '.ui-note'), fill(place === 'sheet' ? MB.sheetNote : MB.folderNote, words));
      this.places.append(card);
    }
    const cancel = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${S.cancel}</button>`);
    setText(this.next, MB.next);
    this.body.append(this.kinds, this.places);
    this.foot.append(cancel, this.next);
    cancel.addEventListener('click', () => this.close());
    this.next.addEventListener('click', () => this.finish());
    this.body.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.finish(); } });
  }

  ask(kinds: SaveKind[]): Promise<SaveChoice | null> {
    this.settle?.(null);
    const holder = q(this.kinds, '.ui-pic-choices');
    holder.replaceChildren(...kinds.map((kind, i) => {
      const opt = el('<label class="ui-pic-choice"><input type="radio" name="save-kind"><span></span></label>');
      const input = q<HTMLInputElement>(opt, 'input');
      input.value = kind.extensions[0] ?? '';
      input.checked = i === 0;
      setText(q(opt, 'span'), kind.name);
      return opt;
    }));
    setHidden(this.kinds, kinds.length < 2);
    q<HTMLInputElement>(this.places, `input[value="${savePlace() ?? 'sheet'}"]`).checked = true;
    return new Promise((resolve) => {
      this.settle = resolve;
      this.open(this.next);
    });
  }

  private answer(choice: SaveChoice | null): void {
    const settle = this.settle;
    this.settle = null;
    super.close();
    settle?.(choice);
  }

  private finish(): void {
    const place = q<HTMLInputElement>(this.places, 'input:checked').value as SavePlace;
    keepSavePlace(place);
    this.answer({ place, ext: this.kinds.querySelector<HTMLInputElement>('input:checked')?.value ?? '' });
  }

  override close(): void { this.answer(null); }
}

let dialog: SaveAsk | null = null;

/** Asked on a phone or tablet the first time, and again whenever there is a file type to choose. */
export async function askWhere(kinds: SaveKind[]): Promise<SaveChoice | null> {
  const kept = savePlace();
  if (kept && kinds.length < 2) return { place: kept, ext: kinds[0]?.extensions[0] ?? '' };
  dialog ??= new SaveAsk();
  return dialog.ask(kinds);
}
