import * as THREE from 'three';
import type { ModelScene } from './model-scene';

const SLOW_MS = 60;
const SETTLE_MS = 180;

export class Pace {
  private readonly last = new THREE.Matrix4();
  private prev = 0;
  private timer = 0;
  private quick = false;

  constructor(
    private readonly model: ModelScene,
    private readonly camera: THREE.Camera,
    private readonly redraw: () => void,
  ) {}

  before(now: number): void {
    const moving = !this.last.equals(this.camera.matrixWorld);
    this.last.copy(this.camera.matrixWorld);
    if (!moving) return;
    if (this.prev && now - this.prev > SLOW_MS) this.setQuick(true);
    this.prev = now;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.settle(), SETTLE_MS);
  }

  dispose(): void {
    window.clearTimeout(this.timer);
  }

  private settle(): void {
    this.prev = 0;
    if (!this.quick) return;
    this.setQuick(false);
    this.redraw();
  }

  private setQuick(on: boolean): void {
    this.quick = on;
    this.model.showLines(!on);
  }
}
