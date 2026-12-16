import * as THREE from 'three';
import type { CameraRig } from './camera';
import type { ModelScene } from './model-scene';

const SLOW_MS = 60;
const SETTLE_MS = 180;

export class Pace {
  private readonly turn = new THREE.Quaternion();
  private readonly target = new THREE.Vector3();
  private distance = NaN;
  private orthographic = false;
  private fov = NaN;
  private prev = 0;
  private timer = 0;
  private quick = false;
  private wanted = true;

  constructor(
    private readonly model: ModelScene,
    private readonly rig: CameraRig,
    private readonly redraw: () => void,
  ) {}

  before(now: number): void {
    const moving = this.looked();
    if (this.model.playing) {
      this.prev = 0;
      window.clearTimeout(this.timer);
      if (this.quick) this.setQuick(false);
      return;
    }
    if (!moving) return;
    if (this.prev && now - this.prev > SLOW_MS) this.setQuick(true);
    this.prev = now;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.settle(), SETTLE_MS);
  }

  dispose(): void {
    window.clearTimeout(this.timer);
  }

  private looked(): boolean {
    const r = this.rig;
    const same = this.turn.equals(r.turn) && this.target.equals(r.target) && this.distance === r.distance && this.orthographic === r.orthographic && this.fov === r.fov;
    if (same) return false;
    this.turn.copy(r.turn);
    this.target.copy(r.target);
    this.distance = r.distance;
    this.orthographic = r.orthographic;
    this.fov = r.fov;
    return true;
  }

  private settle(): void {
    this.prev = 0;
    if (!this.quick) return;
    this.setQuick(false);
    this.redraw();
  }

  private setQuick(on: boolean): void {
    if (on && !this.quick) this.wanted = this.model.linesShown;
    this.quick = on;
    this.model.showLines(on ? false : this.wanted);
  }
}
