export const THUMB_COLOUR = 71;
const KEEP = 600;

interface Want { part: string; px: number; key: string }

export class Thumbs {
  private readonly want = new WeakMap<HTMLElement, Want>();
  private readonly seen = new Set<HTMLElement>();
  private readonly urls = new Map<string, string>();
  private readonly asking = new Map<string, Promise<string>>();
  private readonly watcher: IntersectionObserver;
  private gone = false;

  constructor(private readonly draw: (part: string, colour: number, px: number) => Promise<string>, root: HTMLElement) {
    this.watcher = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const node = entry.target as HTMLElement;
        if (entry.isIntersecting) {
          this.seen.add(node);
          this.show(node);
        } else {
          this.seen.delete(node);
        }
      }
    }, { root });
  }

  watch(node: HTMLElement): void {
    this.watcher.observe(node);
  }

  assign(node: HTMLElement, part: string, px: number): void {
    const key = `${part.toLowerCase()}|${THUMB_COLOUR}|${px}`;
    if (this.want.get(node)?.key === key) return;
    this.want.set(node, { part, px, key });
    const img = this.img(node);
    if (img && img.dataset.key !== key) {
      img.classList.remove('is-loaded');
      img.removeAttribute('src');
      delete img.dataset.key;
    }
    if (this.seen.has(node)) this.show(node);
  }

  release(node: HTMLElement): void {
    this.want.delete(node);
    const img = this.img(node);
    if (img && img.dataset.key) {
      img.classList.remove('is-loaded');
      img.removeAttribute('src');
      delete img.dataset.key;
    }
  }

  dispose(): void {
    this.gone = true;
    this.watcher.disconnect();
    this.seen.clear();
  }

  private img(node: HTMLElement): HTMLImageElement | null {
    return node.querySelector<HTMLImageElement>('img');
  }

  private show(node: HTMLElement): void {
    const want = this.want.get(node);
    const img = this.img(node);
    if (!want || !img || img.dataset.key === want.key) return;
    const kept = this.urls.get(want.key);
    if (kept) {
      this.paint(node, img, want.key, kept);
      return;
    }
    let asked = this.asking.get(want.key);
    if (!asked) {
      asked = this.draw(want.part, THUMB_COLOUR, want.px);
      this.asking.set(want.key, asked);
    }
    asked.then((url) => {
      this.asking.delete(want.key);
      if (this.gone || !url) return;
      this.keep(want.key, url);
      if (this.want.get(node)?.key === want.key) this.paint(node, img, want.key, url);
    }, () => {
      this.asking.delete(want.key);
    });
  }

  private keep(key: string, url: string): void {
    this.urls.delete(key);
    this.urls.set(key, url);
    if (this.urls.size > KEEP) {
      const oldest = this.urls.keys().next().value;
      if (oldest !== undefined) this.urls.delete(oldest);
    }
  }

  private paint(node: HTMLElement, img: HTMLImageElement, key: string, url: string): void {
    img.dataset.key = key;
    img.src = url;
    img.decode().then(() => {
      if (img.dataset.key === key && this.want.get(node)?.key === key) img.classList.add('is-loaded');
    }, () => undefined);
  }
}
