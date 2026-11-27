import { isNotFound, readInfo, type PartInfo } from './types';

const LIMIT = 2000;

export class PartDetails {
  private readonly known = new Map<string, Promise<PartInfo | null>>();

  constructor(private readonly get: (path: string) => Promise<any>) {}

  read(name: string): Promise<PartInfo | null> {
    const key = name.toLowerCase();
    const held = this.known.get(key);
    if (held) {
      this.known.delete(key);
      this.known.set(key, held);
      return held;
    }
    const asked = this.get(`/api/parts/${encodeURIComponent(name)}`).then(
      (raw) => readInfo(raw),
      (err) => {
        if (isNotFound(err)) return null;
        if (this.known.get(key) === asked) this.known.delete(key);
        throw err;
      },
    );
    this.known.set(key, asked);
    if (this.known.size > LIMIT) {
      const oldest = this.known.keys().next().value;
      if (oldest !== undefined) this.known.delete(oldest);
    }
    return asked;
  }

  forget(): void {
    this.known.clear();
  }
}
