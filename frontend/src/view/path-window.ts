import * as THREE from 'three';
import type { CameraPose } from './camera';
import { CameraRig } from './camera';
import type { ToolHost } from './scene-tool';

/** A second, small picture in the view: what a camera sees. The model is drawn again only when that camera or the model
 *  has changed; while the person turns the view, the picture taken before is shown again. */
export class CameraWindow {
  private frame: HTMLElement | null = null;
  private pose: CameraPose | null = null;
  private readonly rig = new CameraRig();
  private readonly target = new THREE.WebGLRenderTarget(16, 16, { samples: 4, colorSpace: THREE.SRGBColorSpace });
  private readonly flat = new THREE.Scene();
  private readonly lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly sheet: THREE.MeshBasicMaterial;
  private rect = { x: 0, y: 0, w: 0, h: 0 };
  private stale = true;
  private placed = false;
  private seen = '';
  private readonly watch: ResizeObserver;

  constructor(private readonly h: ToolHost) {
    this.sheet = new THREE.MeshBasicMaterial({ map: this.target.texture, depthTest: false, depthWrite: false, toneMapped: false });
    this.flat.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sheet));
    this.watch = new ResizeObserver(() => this.moved());
    this.watch.observe(h.host);
  }

  /** The box in the page whose inside shows the picture; null to stop. */
  into(frame: HTMLElement | null): void {
    if (frame === this.frame) return;
    if (this.frame) this.watch.unobserve(this.frame);
    this.frame = frame;
    if (frame) this.watch.observe(frame);
    this.moved();
  }

  moved(): void {
    this.placed = false;
    this.h.invalidate();
  }

  look(pose: CameraPose | null): void {
    this.pose = pose;
    this.stale = true;
    this.h.invalidate();
  }

  draw(): void {
    if (!this.frame || !this.pose) return;
    if (!this.placed) this.place();
    const { x, y, w, h } = this.rect;
    if (w < 8 || h < 8) return;
    const { renderer, rig } = this.h;
    const now = [...rig.camera.position.toArray(), ...rig.camera.quaternion.toArray(), rig.camera.fov].join();
    if (this.stale || now === this.seen) this.take(this.pose, w, h);
    this.seen = now;
    this.stale = false;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    const whole = this.h.whole();
    renderer.setViewport(x, whole.height - y - h, w, h);
    renderer.render(this.flat, this.lens);
    renderer.setViewport(0, 0, whole.width, whole.height);
    renderer.autoClear = auto;
  }

  dispose(): void {
    this.watch.disconnect();
    this.target.dispose();
    this.sheet.dispose();
  }

  private place(): void {
    this.placed = true;
    this.stale = true;
    const a = this.h.host.getBoundingClientRect();
    const b = (this.frame as HTMLElement).getBoundingClientRect();
    this.rect = { x: Math.round(b.left - a.left), y: Math.round(b.top - a.top), w: Math.round(b.width), h: Math.round(b.height) };
  }

  private take(pose: CameraPose, w: number, h: number): void {
    const { renderer, scene, lights, ground, aids } = this.h;
    const ratio = renderer.getPixelRatio();
    this.target.setSize(Math.round(w * ratio), Math.round(h * ratio));
    this.rig.size(w, h);
    this.rig.setBounds(this.h.box());
    this.rig.place(pose, false);
    const hidden = aids().map((o) => [o, o.visible] as const);
    for (const [o] of hidden) o.visible = false;
    ground.follow(this.rig.target, this.rig.camera, this.rig.distance);
    lights.aim(this.rig.camera, this.rig.target);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.rig.camera);
    renderer.setRenderTarget(null);
    for (const [o, on] of hidden) o.visible = on;
    lights.aim(this.h.rig.camera, this.h.rig.target);
    ground.follow(this.h.rig.target, this.h.rig.camera, this.h.rig.distance);
  }
}
