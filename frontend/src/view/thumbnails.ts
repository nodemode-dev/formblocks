import * as THREE from 'three';
import { Batch } from './batch';
import type { ColourTable } from './colours';
import { makeLights } from './lights';
import type { Materials } from './materials';
import { aimOf } from './named-views';
import type { PartShape } from './part-shape';

const NONE = [0, 0, 0, 0] as const;
const EDGE_TO_BODY = 0.7;
const OVERSAMPLE = 2;

class Snapshot {
  readonly canvas = document.createElement('canvas');
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 1e5);
  private readonly lights = makeLights();
  private queue: Promise<unknown> = Promise.resolve();

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setClearColor(0, 0);
    this.scene.add(this.lights.group);
  }

  draw(shape: PartShape, colour: number, table: ColourTable, materials: Materials, px: number): Promise<string> {
    const job = this.queue.then(() => this.render(shape, colour, table, materials, px));
    this.queue = job.catch(() => undefined);
    return job;
  }

  private async render(shape: PartShape, colour: number, table: ColourTable, materials: Materials, px: number): Promise<string> {
    const size = Math.max(8, Math.round(px * Math.min(window.devicePixelRatio || 1, 2) * OVERSAMPLE));
    this.renderer.setSize(size, size, false);
    const holder = new THREE.Group();
    this.scene.add(holder);
    const batch = new Batch(shape.mesh.name, colour, holder, materials, materials.faces, materials.lines);
    const body = table.solid(colour);
    const edge = table.edgeOf(colour);
    const lighter = edge.r + edge.g + edge.b > body.r + body.g + body.b;
    batch.add('thumb', new THREE.Matrix4(), NONE, lighter ? [body.r, body.g, body.b, EDGE_TO_BODY] : NONE);
    batch.attach(shape, table);
    const sphere = shape.box.getBoundingSphere(new THREE.Sphere());
    const aim = aimOf('iso');
    const distance = Math.max(sphere.radius, 1) / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 1.02;
    this.camera.position.copy(sphere.center).addScaledVector(aim.from, distance);
    this.camera.up.copy(aim.up);
    this.camera.lookAt(sphere.center);
    this.camera.near = Math.max(0.5, distance - sphere.radius * 2);
    this.camera.far = distance + sphere.radius * 2;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);
    this.lights.aim(this.camera, sphere.center);
    this.renderer.render(this.scene, this.camera);
    batch.dispose();
    holder.removeFromParent();
    const blob = await new Promise<Blob | null>((resolve) => this.canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('the thumbnail could not be drawn');
    return URL.createObjectURL(blob);
  }
}

let snapshot: Snapshot | null = null;

export class Thumbnails {
  private readonly made = new Map<string, Promise<string>>();

  constructor(
    private readonly load: (part: string) => Promise<PartShape | null>,
    private readonly table: ColourTable,
    private readonly materials: Materials,
    private readonly tableReady: Promise<void>,
  ) {}

  get(part: string, colour: number, px: number): Promise<string> {
    const key = `${part.toLowerCase()}|${colour}|${px}`;
    let url = this.made.get(key);
    if (!url) {
      url = Promise.all([this.load(part), this.tableReady]).then(([shape]) => {
        if (!shape) throw new Error(`no mesh for ${part}`);
        snapshot ??= new Snapshot();
        return snapshot.draw(shape, colour, this.table, this.materials, px);
      });
      url.catch(() => this.made.delete(key));
      this.made.set(key, url);
    }
    return url;
  }

  forget(): void {
    this.made.clear();
  }

  dispose(): void {
    for (const url of this.made.values()) void url.then((u) => URL.revokeObjectURL(u), () => undefined);
    this.made.clear();
  }
}
