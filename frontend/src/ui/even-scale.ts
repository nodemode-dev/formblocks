import { readScale, UI_SCALE_EVENT } from './ui-scale';

/** Where the interface size is CSS zoom on the root (Android, iPhone, iPad, a browser), the browser tells pointers and
 *  the window's size in the screen's pixels while every width and left offset is in the page's own, and browsers before
 *  2024 tell boxes in the page's pixels, later ones in the screen's. Here all of them answer in the page's own, so code
 *  that sets a place from a pointer or a box is right at every size. At 100% and in the desktop app nothing is changed. */

let zoom = 1;
let boxes = 1;
let ready = false;

type Getter = (this: unknown) => number;

const nativeBox = Element.prototype.getBoundingClientRect;

function measure(): void {
  zoom = Number(document.documentElement.style.getPropertyValue('zoom')) || 1;
  const own = document.body.offsetWidth;
  const told = nativeBox.call(document.body).width;
  boxes = zoom !== 1 && own > 0 && Math.abs(told / own - zoom) < Math.abs(told / own - 1) ? zoom : 1;
}

function evenGetter(holder: object, name: string): void {
  const kept = Object.getOwnPropertyDescriptor(holder, name);
  const read = kept?.get as Getter | undefined;
  if (!kept?.configurable || !read) return;
  Object.defineProperty(holder, name, { ...kept, get(this: unknown): number { return read.call(this) / zoom; } });
}

function install(): void {
  ready = true;
  for (const name of ['clientX', 'clientY', 'x', 'y', 'pageX', 'pageY']) evenGetter(MouseEvent.prototype, name);
  if (typeof Touch === 'function') for (const name of ['clientX', 'clientY', 'pageX', 'pageY']) evenGetter(Touch.prototype, name);
  for (const name of ['innerWidth', 'innerHeight']) evenGetter(window, name);
  Element.prototype.getBoundingClientRect = function box(this: Element): DOMRect {
    const r = nativeBox.call(this);
    return boxes === 1 ? r : new DOMRect(r.x / boxes, r.y / boxes, r.width / boxes, r.height / boxes);
  };
  const under = Document.prototype.elementFromPoint;
  Document.prototype.elementFromPoint = function at(this: Document, x: number, y: number): Element | null {
    return under.call(this, x * zoom, y * zoom);
  };
}

function follow(): void {
  if (!ready && readScale() === 1) return;
  if (!ready) install();
  measure();
}

export function startEvenScale(): void {
  if ('__TAURI_INTERNALS__' in window) return;
  document.addEventListener(UI_SCALE_EVENT, follow);
  follow();
}
