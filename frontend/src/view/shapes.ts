import { decodeMesh } from './mesh-format';
import { PartShape } from './part-shape';

export class ShapeStore {
  private readonly ready = new Map<string, PartShape>();
  private readonly waiting = new Map<string, Promise<PartShape | null>>();
  private readonly failed = new Map<string, string>();
  private age = 0;

  constructor(private readonly fetchMesh: (part: string) => Promise<ArrayBuffer>) {}

  get(part: string): PartShape | null {
    return this.ready.get(part.toLowerCase()) ?? null;
  }

  failure(part: string): string | null {
    return this.failed.get(part.toLowerCase()) ?? null;
  }

  load(part: string): Promise<PartShape | null> {
    const key = part.toLowerCase();
    const have = this.ready.get(key);
    if (have) return Promise.resolve(have);
    if (this.failed.has(key)) return Promise.resolve(null);
    let pending = this.waiting.get(key);
    if (!pending) {
      const age = this.age;
      pending = this.fetchMesh(part)
        .then((bytes) => {
          const shape = new PartShape(decodeMesh(bytes));
          if (age === this.age) this.ready.set(key, shape);
          return shape;
        })
        .catch((err: unknown) => {
          if (age === this.age) this.failed.set(key, err instanceof Error ? err.message : String(err));
          return null;
        })
        .finally(() => { if (age === this.age) this.waiting.delete(key); });
      this.waiting.set(key, pending);
    }
    return pending;
  }

  forget(): void {
    this.age++;
    this.ready.clear();
    this.waiting.clear();
    this.failed.clear();
  }

  get pending(): number {
    return this.waiting.size;
  }
}
