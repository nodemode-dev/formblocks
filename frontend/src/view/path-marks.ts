import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { CameraPose } from './camera';
import { unitsAt } from './scene-tool';
import type { SceneInk } from './tokens';

const LINE_PX = 2.5;
const FAINT = 0.35;
const DISC_PX = 22;
const DOT_PX = 11;
const TARGET_PX = 20;
const PLUS_PX = 22;
const LENS_PX = 30;
const TRAVEL_PX = 40;
const SHEET = 64;
const MANY = 24;
const WIDE = 0.8;
const TALL = 0.5;

const viewport = new THREE.Vector4();
const at = new THREE.Vector3();
const look = new THREE.Matrix4();

const PYRAMID = [[-WIDE, TALL], [WIDE, TALL], [WIDE, -TALL], [-WIDE, -TALL]].flatMap(([x = 0, y = 0], i, all) => {
  const [u = 0, v = 0] = all[(i + 1) % 4] ?? [];
  return [0, 0, 0, x, y, -1, x, y, -1, u, v, -1];
});

export interface MarkKey { eye: THREE.Vector3; aim: THREE.Vector3 }

type Face = 'plain' | 'on' | 'target' | 'plus';

function ink(c: THREE.Color): string { return `#${c.getHexString()}`; }
const bright = (c: THREE.Color): number => { const s = c.clone().convertLinearToSRGB(); return s.r * 0.3 + s.g * 0.59 + s.b * 0.11; };

/** Draws a path in the overlay: the line flown, a numbered mark with its lens at each point, the target of the chosen
 *  one, and a small camera on the way. Marks keep their size on the screen. */
export class PathMarks {
  readonly group = new THREE.Group();
  private readonly solid = new LineMaterial({ linewidth: LINE_PX, worldUnits: false, transparent: true });
  private readonly faint = new LineMaterial({ linewidth: LINE_PX, worldUnits: false, transparent: true, opacity: FAINT, depthTest: false, depthWrite: false });
  private readonly thin = new LineMaterial({ linewidth: 1.5, worldUnits: false, transparent: true, depthTest: false, depthWrite: false });
  private readonly strong = new LineMaterial({ linewidth: 2.5, worldUnits: false, transparent: true, depthTest: false, depthWrite: false });
  private readonly sight = new LineMaterial({ linewidth: 1.5, worldUnits: false, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false });
  private readonly pyramid = new LineSegmentsGeometry();
  private readonly lines: [Line2, Line2];
  private readonly aimLine: Line2;
  private readonly discs: Array<{ disc: THREE.Sprite; lens: LineSegments2; key: MarkKey; face: string }> = [];
  private readonly target: THREE.Sprite;
  private readonly plus: THREE.Sprite;
  private readonly traveller = new THREE.Group();
  private readonly body: THREE.MeshBasicMaterial;
  private readonly sheets = new Map<string, THREE.SpriteMaterial>();
  private travels = false;
  private chosen = -1;
  private count = 0;

  constructor(private colours: SceneInk) {
    this.pyramid.setPositions(PYRAMID);
    const first = new LineGeometry();
    first.setPositions([0, 0, 0, 0, 0, 0]);
    const line = (m: LineMaterial, order: number): Line2 => {
      const l = new Line2(first, m);
      l.frustumCulled = false;
      l.renderOrder = order;
      this.sized(l, m);
      this.group.add(l);
      return l;
    };
    this.lines = [line(this.faint, 1), line(this.solid, 2)];
    this.aimLine = line(this.sight, 3);
    this.target = this.sprite('target', '', 8);
    this.plus = this.sprite('plus', '+', 9);
    this.target.visible = this.plus.visible = false;
    this.body = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.5), this.body);
    box.position.z = 0.25;
    box.renderOrder = 6;
    const cone = new LineSegments2(this.pyramid, this.strong);
    cone.renderOrder = 6;
    cone.scale.setScalar(0.62);
    this.sized(cone, this.strong);
    this.traveller.add(box, cone);
    this.traveller.visible = false;
    this.group.add(this.traveller);
    this.ink(colours);
  }

  line(points: number[]): void {
    for (const l of this.lines) l.visible = points.length > 3;
    if (points.length <= 3) return;
    const g = new LineGeometry();
    g.setPositions(points);
    const old = this.lines[0].geometry;
    for (const l of this.lines) l.geometry = g;
    old.dispose();
  }

  keys(keys: MarkKey[], chosen: number, part: 'eye' | 'target'): void {
    this.count = keys.length;
    while (this.discs.length > keys.length) {
      const gone = this.discs.pop();
      if (gone) this.group.remove(gone.disc, gone.lens);
    }
    keys.forEach((key, i) => {
      let mark = this.discs[i];
      if (!mark) {
        const lens = new LineSegments2(this.pyramid, this.thin);
        lens.renderOrder = 4;
        lens.frustumCulled = false;
        this.sized(lens, this.thin);
        this.group.add(lens);
        mark = { disc: this.sprite('plain', '', 7), lens, key, face: '' };
        this.discs.push(mark);
      }
      mark.key = key;
      const face: Face = i === chosen ? 'on' : 'plain';
      const text = keys.length > MANY && i !== chosen ? '' : String(i + 1);
      if (mark.face !== face + text) { mark.face = face + text; mark.disc.material = this.sheet(face, text); }
      mark.disc.renderOrder = i === chosen ? 8 : 7;
      mark.disc.position.copy(key.eye);
      this.aimed(mark.lens, key.eye, key.aim);
    });
    this.chosen = chosen;
    const on = keys[chosen];
    this.target.visible = this.aimLine.visible = on !== undefined;
    if (!on) return;
    this.target.position.copy(on.aim);
    this.target.material = this.sheet('target', part === 'target' ? 'on' : '');
    const g = new LineGeometry();
    g.setPositions([...on.eye.toArray(), ...on.aim.toArray()]);
    this.aimLine.geometry.dispose();
    this.aimLine.geometry = g;
  }

  travel(pose: CameraPose | null): void {
    this.travels = pose !== null;
    if (pose) {
      this.traveller.position.fromArray(pose.position);
      look.lookAt(this.traveller.position, at.fromArray(pose.target), new THREE.Vector3().fromArray(pose.up));
      this.traveller.quaternion.setFromRotationMatrix(look);
    }
  }

  offer(point: THREE.Vector3 | null): void {
    this.plus.visible = point !== null;
    if (point) this.plus.position.copy(point);
  }

  get offered(): THREE.Vector3 | null { return this.plus.visible ? this.plus.position : null; }

  fit(camera: THREE.PerspectiveCamera, height: number, scale: number): void {
    const small = this.count > MANY;
    this.discs.forEach(({ disc, lens, key }, i) => {
      const unit = unitsAt(key.eye, camera, height);
      const on = i === this.chosen;
      disc.visible = unit > 0;
      lens.visible = unit > 0 && (on || !small);
      disc.scale.setScalar(unit * scale * (small && !on ? DOT_PX : DISC_PX));
      lens.scale.setScalar(Math.max(1e-6, unit * scale * LENS_PX * (on ? 1.25 : 1)));
    });
    this.target.scale.setScalar(unitsAt(this.target.position, camera, height) * scale * TARGET_PX);
    if (this.plus.visible) this.plus.scale.setScalar(unitsAt(this.plus.position, camera, height) * scale * PLUS_PX);
    const unit = unitsAt(this.traveller.position, camera, height);
    this.traveller.visible = this.travels && unit > 0;
    this.traveller.scale.setScalar(Math.max(1e-6, unit * scale * TRAVEL_PX));
  }

  ink(colours: SceneInk): void {
    this.colours = colours;
    for (const m of [this.solid, this.faint, this.strong]) m.color.copy(colours.select);
    for (const m of [this.thin, this.sight]) m.color.copy(colours.ghost);
    this.body.color.copy(colours.select);
    const old = [...this.sheets.values()];
    this.sheets.clear();
    for (const m of this.discs) { m.face = ''; m.disc.material = this.sheet('plain', ''); }
    this.target.material = this.sheet('target', '');
    this.plus.material = this.sheet('plus', '+');
    for (const m of old) { m.map?.dispose(); m.dispose(); }
  }

  dispose(): void {
    for (const m of this.sheets.values()) { m.map?.dispose(); m.dispose(); }
    for (const m of [this.solid, this.faint, this.thin, this.strong, this.sight, this.body]) m.dispose();
    this.pyramid.dispose();
    this.lines[0].geometry.dispose();
    this.aimLine.geometry.dispose();
  }

  private sized(line: Line2 | LineSegments2, material: LineMaterial): void {
    line.onBeforeRender = (renderer: THREE.WebGLRenderer) => { renderer.getViewport(viewport); material.resolution.set(viewport.z, viewport.w); };
  }

  private aimed(node: THREE.Object3D, eye: THREE.Vector3, aim: THREE.Vector3): void {
    node.position.copy(eye);
    look.lookAt(eye, aim, Math.hypot(aim.x - eye.x, aim.z - eye.z) < 1e-3 ? THREE.Object3D.DEFAULT_UP.clone().set(0, 0, -1) : THREE.Object3D.DEFAULT_UP);
    node.quaternion.setFromRotationMatrix(look);
  }

  private sprite(face: Face, text: string, order: number): THREE.Sprite {
    const s = new THREE.Sprite(this.sheet(face, text));
    s.renderOrder = order;
    this.group.add(s);
    return s;
  }

  private sheet(face: Face, text: string): THREE.SpriteMaterial {
    const id = face + text;
    const held = this.sheets.get(id);
    if (held) return held;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SHEET;
    const c = canvas.getContext('2d');
    if (c) this.paint(c, face, text);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const made = new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true, toneMapped: false });
    this.sheets.set(id, made);
    return made;
  }

  private paint(c: CanvasRenderingContext2D, face: Face, text: string): void {
    const { select, background, ghost } = this.colours;
    const mid = SHEET / 2;
    const accent = ink(select);
    const paper = ink(background);
    c.lineWidth = 5;
    c.strokeStyle = accent;
    c.beginPath();
    if (face === 'target') {
      const lit = text === 'on';
      c.arc(mid, mid, mid - 14, 0, Math.PI * 2);
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { c.moveTo(mid + x * 10, mid + y * 10); c.lineTo(mid + x * (mid - 3), mid + y * (mid - 3)); }
      c.lineWidth = 11;
      c.strokeStyle = paper;
      c.stroke();
      c.lineWidth = 5;
      c.strokeStyle = accent;
      c.stroke();
      c.beginPath();
      c.arc(mid, mid, lit ? 9 : 5, 0, Math.PI * 2);
      c.fillStyle = accent;
      c.fill();
      return;
    }
    const full = face !== 'plain';
    c.arc(mid, mid, mid - 4, 0, Math.PI * 2);
    c.fillStyle = full ? accent : paper;
    c.fill();
    if (full) c.strokeStyle = paper;
    c.stroke();
    c.fillStyle = full ? (bright(select) > 0.55 ? '#000000' : '#ffffff') : ink(ghost);
    if (!text) { c.beginPath(); c.arc(mid, mid, 9, 0, Math.PI * 2); c.fill(); return; }
    c.font = `700 ${text.length > 2 ? 26 : 34}px Inter, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, mid, mid + 2);
  }
}
