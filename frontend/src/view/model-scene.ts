import * as THREE from 'three';
import { sceneMatrix } from './axes';
import { Batch, PLASTIC, sharedGeometry, type BatchLook, type Finish, type SharedGeometry, type Tint } from './batch';
import type { ColourTable } from './colours';
import type { ViewChanges, ViewDoc, ViewPlacement, ViewState, ViewSubmodel } from './doc-types';
import { HALO_FROM, Halos, type Halo } from './glow';
import type { Materials } from './materials';
import { missingShape } from './missing';
import type { PartShape } from './part-shape';
import type { Glowing } from './scene-lights';
import type { ShapeStore } from './shapes';
import { surfaceKey, type Surfaces } from './surface';
import type { SceneInk } from './tokens';

const MAIN_COLOUR = 16;
const FADE = 0.55;
const LEFT_BEHIND = 0.7;
const SELECT_FACE = 0.38;
const HOVER_LINE = 0.85;
const CLASH_FACE = 0.82;
const FROZEN_FACE = 0.78;
const UNSEEN = 0.002;
const SORTED_MOST = 400;
const FADE_ORDER = 10;
const OUTLINE_ORDER = 1e6;

interface Context {
  world: THREE.Matrix4;
  colour: number;
  prefix: string;
  pick: string | null;
  hidden: boolean;
  finish: Finish;
  step: number | null;
  stack: string[];
}

interface Node {
  key: string;
  id: string;
  ctx: Context;
  world: THREE.Matrix4;
  part: string;
  colour: number;
  pick: string | null;
  hidden: boolean;
  finish: Finish;
  step: number | null;
  use: string | null;
  children: string[];
  batch: Batch | null;
  slot: number;
  outline: Batch | null;
  outlineSlot: number;
}

interface Sub {
  key: string;
  name: string;
  ids: string[];
}

export interface SceneLook {
  step: number | null;
  lastStep: number | null;
  fade: boolean;
  plain: boolean;
  fadeInk: THREE.Color | null;
  alone?: boolean;
  see?: string[];
}

export interface SceneStats {
  instances: number;
  triangles: number;
  batches: number;
  missing: Array<{ part: string; reason: string }>;
}

const NONE: Tint = [0, 0, 0, 0];

const finishKey = (f: Finish): string => `${f.glow}${f.ink}|${surfaceKey(f.surface?.spec)}`;

export type Highlight = 'tint' | 'outline' | 'off';

export interface PlayPart {
  key: string;
  id: string;
  part: string;
  colour: number;
  step: number;
  order: number;
  world: THREE.Matrix4;
  /** The part's bounds where it stands, in scene axes. */
  box: THREE.Box3;
}

export interface PlayState {
  matrix: THREE.Matrix4;
  face?: Tint;
  line?: Tint;
  /** How solid the part is, faces and edges, 0 to 1; solid when left out. */
  opacity?: number;
  /** The part's outline where it belongs, hidden lines removed, whether or not the part is there: a colour and how solid. */
  outline?: Tint;
}
const lower = (s: string): string => s.trim().replace(/\\/g, '/').toLowerCase();

export class ModelScene {
  readonly root = new THREE.Group();
  private readonly placements = new Map<string, ViewPlacement>();
  private readonly subs = new Map<string, Sub>();
  private readonly nodes = new Map<string, Node>();
  private readonly byId = new Map<string, Set<string>>();
  private readonly byPick = new Map<string, Set<string>>();
  private readonly usesOf = new Map<string, Set<string>>();
  private readonly batches = new Map<string, Batch>();
  private main = '';
  private top = '';
  private edited = '';
  private step: number | null = null;
  private selection = new Set<string>();
  private hover: string | null = null;
  private dragged = new Set<string>();
  private fade = true;
  private lastStep: number | null = null;
  private plain = false;
  private fadeInk: THREE.Color | null = null;
  private lines = true;
  private wide = false;
  private highlight: Highlight = 'tint';
  private alone = false;
  private firstUse: string | null = null;
  private wire = false;
  private see = new Set<string>();
  private readonly scratch = new THREE.Matrix4();
  private turned = new Set<string>();
  private clashing = new Set<string>();
  private readonly turn = new THREE.Matrix4();
  private readonly posed = new THREE.Matrix4();
  private play: Map<string, PlayState | null> | null = null;
  private reach: THREE.Box3 | null = null;
  private crowd = false;
  private readonly looks = new Map<string, Batch[]>();
  private readonly shared = new Map<string, SharedGeometry>();
  private readonly near = new THREE.Vector3();
  private shifts: Map<string, THREE.Matrix4> | null = null;
  private only: Set<string> | null = null;
  private within: string | null = null;
  private dim: Set<string> | null = null;
  private readonly halos = new Halos();
  private halosOld = false;

  constructor(
    private readonly shapes: ShapeStore,
    private readonly table: ColourTable,
    private readonly materials: Materials,
    private ink: SceneInk,
    private readonly told: () => void,
    private readonly tableReady: Promise<void>,
    private readonly surfaces: Surfaces,
  ) {
    this.root.name = 'model';
    this.root.matrixAutoUpdate = false;
    this.root.add(this.halos.mesh);
  }

  private changed(): void {
    this.halosOld = true;
    this.told();
  }

  setDoc(doc: ViewDoc): void {
    this.placements.clear();
    this.subs.clear();
    const all: ViewSubmodel[] = [doc.model.main, ...doc.model.submodels];
    for (const sub of all) {
      const entry: Sub = { key: sub.key, name: sub.name, ids: [] };
      if (!this.subs.has(lower(sub.name))) this.subs.set(lower(sub.name), entry);
      for (const p of sub.placements ?? []) {
        this.placements.set(p.id, p);
        entry.ids.push(p.id);
      }
    }
    this.main = lower(doc.model.main.name);
    this.readState(doc);
    this.rebuild();
  }

  applyChanges(changes: ViewChanges): void {
    if (changes.reset) {
      if (changes.doc) this.setDoc(changes.doc);
      return;
    }
    let structural = false;
    for (const sub of changes.submodels ?? []) {
      let entry = [...this.subs.values()].find((s) => s.key === sub.key);
      if (entry && lower(entry.name) !== lower(sub.name)) {
        this.subs.delete(lower(entry.name));
        entry.name = sub.name;
        this.subs.set(lower(sub.name), entry);
        structural = true;
      } else if (!entry) {
        entry = { key: sub.key, name: sub.name, ids: [] };
        this.subs.set(lower(sub.name), entry);
      }
      if (!sub.steps) continue;
      entry.ids = sub.steps.flatMap((step) => step.placements);
      for (const [at, step] of sub.steps.entries()) for (const id of step.placements) {
        const p = this.placements.get(id);
        if (!p || p.step === at + 1) continue;
        const moved = { ...p, step: at + 1 };
        this.placements.set(id, moved);
        if (!structural) for (const key of [...(this.byId.get(id) ?? [])]) this.patch(key, moved);
      }
      for (const id of entry.ids) {
        const p = this.placements.get(id);
        if (!p || lower(p.submodel ?? '') === lower(sub.name)) continue;
        this.placements.set(id, { ...p, submodel: sub.name });
        structural = true;
      }
    }
    for (const name of changes.removedSubmodels ?? []) {
      if (this.subs.delete(lower(name))) structural = true;
    }
    if (changes.mainKey !== undefined) {
      const main = [...this.subs.values()].find((s) => s.key === changes.mainKey);
      if (main && lower(main.name) !== this.main) {
        this.main = lower(main.name);
        structural = true;
      }
    }
    for (const id of changes.removed ?? []) {
      const old = this.placements.get(id);
      this.placements.delete(id);
      if (old) this.moveBetween(id, old.submodel, null);
      if (!structural) for (const key of [...(this.byId.get(id) ?? [])]) this.removeSubtree(key);
    }
    for (const p of changes.changed ?? []) {
      const old = this.placements.get(p.id);
      this.placements.set(p.id, p);
      if (old && old.submodel !== p.submodel) {
        this.moveBetween(p.id, old.submodel, p.submodel);
        if (!structural) for (const key of [...(this.byId.get(p.id) ?? [])]) this.removeSubtree(key);
        if (!structural) this.expandNew(p);
      } else if (!structural) {
        this.turned.delete(p.id);
        for (const key of [...(this.byId.get(p.id) ?? [])]) this.patch(key, p);
      }
    }
    for (const p of changes.added ?? []) {
      this.placements.set(p.id, p);
      const list = p.submodel ? this.listOf(p.submodel)?.ids : undefined;
      if (list && !list.includes(p.id)) list.push(p.id);
      if (!structural) this.expandNew(p);
    }
    const before = `${this.top}|${this.edited}`;
    this.readState(changes);
    if (structural || before !== `${this.top}|${this.edited}`) this.rebuild();
    else if (this.surfaced) this.tidy();
    this.changed();
  }

  setStep(step: number | null): void {
    if (step === this.step) return;
    this.step = step;
    this.refreshAll();
  }

  setFade(on: boolean): void {
    if (on === this.fade) return;
    this.fade = on;
    this.refreshAll();
  }

  setLastStep(step: number | null): void {
    if (step === this.lastStep) return;
    this.lastStep = step;
    this.refreshAll();
  }

  look(): SceneLook {
    return { step: this.step, lastStep: this.lastStep, fade: this.fade, plain: this.plain, fadeInk: this.fadeInk, alone: this.alone, see: [...this.see] };
  }

  setLook(look: SceneLook): void {
    this.step = look.step;
    this.lastStep = look.lastStep;
    this.fade = look.fade;
    this.plain = look.plain;
    this.fadeInk = look.fadeInk;
    this.alone = look.alone ?? false;
    this.setSee(look.see ?? []);
    this.refreshAll();
  }

  setWire(on: boolean): void {
    if (on === this.wire) return;
    this.wire = on;
    this.refreshAll();
  }

  setAlone(on: boolean): void {
    if (on === this.alone) return;
    this.alone = on;
    this.refreshAll();
  }

  get isAlone(): boolean {
    return this.alone;
  }

  private setSee(ids: string[]): void {
    const next = new Set(ids);
    if (next.size === this.see.size && [...next].every((id) => this.see.has(id))) return;
    const touched = new Set([...this.see, ...next]);
    this.see = next;
    for (const node of this.nodes.values()) {
      if (node.use || !(touched.has(node.id) || (node.pick !== null && touched.has(node.pick)))) continue;
      this.hide(node);
      this.show(node);
    }
  }

  private seeThrough(node: Node): boolean {
    return this.see.has(node.id) || (node.pick !== null && this.see.has(node.pick));
  }

  setHighlight(mode: Highlight): void {
    if (mode === this.highlight) return;
    this.highlight = mode;
    this.refreshAll();
  }

  get linesShown(): boolean {
    return this.lines;
  }

  showLines(on: boolean): void {
    if (on === this.lines) return;
    this.lines = on;
    for (const batch of this.batches.values()) batch.showLines(on);
  }

  get wideLines(): boolean {
    return this.wide;
  }

  setWideLines(on: boolean): void {
    if (on === this.wide) return;
    this.wide = on;
    for (const batch of this.batches.values()) batch.setWide(on);
  }

  ready(): Promise<void> {
    const parts = [...this.batches.values()].map((batch) => this.shapes.load(batch.part));
    const made = [...this.batches.values()].flatMap((batch) => (batch.finish.surface ? [batch.finish.surface.ready] : []));
    return Promise.all([...parts, ...made, this.tableReady]).then(() => undefined);
  }

  stats(): SceneStats {
    let instances = 0;
    let triangles = 0;
    let drawn = 0;
    const missing = new Map<string, string>();
    for (const batch of this.batches.values()) {
      instances += batch.count;
      const why = this.shapes.failure(batch.part);
      if (why) missing.set(batch.part, why);
      else if (batch.shape) {
        triangles += batch.shape.triangles * batch.count;
        if (batch.count) drawn++;
      }
    }
    return { instances, triangles, batches: drawn, missing: [...missing].map(([part, reason]) => ({ part, reason })) };
  }

  setSelection(ids: string[]): void {
    const next = new Set(ids);
    const touched = new Set<string>();
    for (const id of this.selection) if (!next.has(id)) touched.add(id);
    for (const id of next) if (!this.selection.has(id)) touched.add(id);
    this.selection = next;
    for (const id of touched) this.refreshPick(id);
    if (touched.size) this.changed();
  }

  setDragged(ids: string[]): void {
    if (!ids.length && !this.dragged.size) return;
    const before = this.dragged;
    this.dragged = new Set(ids);
    for (const id of before) if (!this.dragged.has(id)) this.refreshPick(id);
    for (const id of this.dragged) if (!before.has(id)) this.refreshPick(id);
    this.changed();
  }

  setOverlaps(ids: string[]): void {
    const next = new Set(ids);
    const touched = [...this.clashing].filter((id) => !next.has(id)).concat(ids.filter((id) => !this.clashing.has(id)));
    if (!touched.length) return;
    this.clashing = next;
    for (const id of touched) {
      for (const key of this.byId.get(id) ?? []) {
        const node = this.nodes.get(key);
        if (node) this.refresh(node);
      }
    }
    this.changed();
  }

  setTurn(ids: string[], matrix: THREE.Matrix4 | null): void {
    const before = this.turned;
    this.turned = matrix ? new Set(ids) : new Set();
    if (matrix) this.turn.copy(matrix);
    for (const id of new Set([...before, ...this.turned])) {
      for (const key of this.byPick.get(id) ?? []) {
        const node = this.nodes.get(key);
        if (node?.batch) node.batch.setMatrix(node.slot, this.poseOf(node));
      }
    }
    this.changed();
  }

  playParts(): PlayPart[] {
    const out: PlayPart[] = [];
    const order = new Map<string, number>();
    for (const sub of this.subs.values()) sub.ids.forEach((id, at) => order.set(id, at));
    for (const node of this.nodes.values()) {
      if (node.use || node.hidden || this.leftOut(node)) continue;
      const id = node.pick ?? node.id;
      out.push({ key: node.key, id, part: node.part, colour: node.colour, step: node.step ?? 0, order: order.get(id) ?? 0, world: node.world.clone(), box: this.boxOf(node) });
    }
    return out;
  }

  private boxOf(node: Node): THREE.Box3 {
    const shape = this.shapeNow(node.part);
    if (shape) return shape.box.clone().applyMatrix4(node.world);
    const at = new THREE.Vector3().setFromMatrixPosition(node.world);
    return new THREE.Box3(at.clone().addScalar(-10), at.clone().addScalar(10));
  }

  get playing(): boolean {
    return this.play !== null;
  }

  /** Everywhere a part goes while playing, so the camera's near plane never cuts one. */
  get playReach(): THREE.Box3 | null {
    return this.play ? this.reach : null;
  }

  setPlay(states: Map<string, PlayState | null> | null, reach: THREE.Box3 | null = null): void {
    const ended = this.play !== null && !states;
    this.play = states;
    this.reach = reach;
    let fading = 0;
    for (const s of states?.values() ?? []) if (s && (s.opacity ?? 1) < 1 && (s.opacity ?? 1) > UNSEEN) fading++;
    const crowd = fading > SORTED_MOST;
    if (crowd !== this.crowd || ended) {
      this.crowd = crowd;
      for (const node of this.nodes.values()) if (node.batch?.look) this.hide(node);
    }
    if (ended) for (const node of this.nodes.values()) this.hideOutline(node);
    this.refreshAll();
    if (ended) this.dropLooks();
  }

  /** Orders the see-through parts far to near for this camera, each drawn depth first so its own inside never shows. */
  arrange(camera: THREE.Camera): void {
    if (this.halosOld) this.placeHalos();
    if (!this.looks.size) return;
    const rows: Array<{ batch: Batch; z: number }> = [];
    for (const list of this.looks.values()) {
      for (const batch of list) {
        if (!batch.count) continue;
        if (batch.look?.how === 'outline') { batch.setOrder(OUTLINE_ORDER); continue; }
        if (this.crowd || !batch.shape) { batch.setOrder(FADE_ORDER); continue; }
        batch.shape.box.getCenter(this.near).applyMatrix4(batch.matrixAt(0, this.scratch)).applyMatrix4(camera.matrixWorldInverse);
        rows.push({ batch, z: this.near.z });
      }
    }
    rows.sort((a, b) => a.z - b.z).forEach((row, i) => row.batch.setOrder(FADE_ORDER + i * 3));
  }

  private placeHalos(): void {
    this.halosOld = false;
    this.halos.set(this.shining());
  }

  /** Tells the halos what else they fade over. */
  haloMeets(objects: THREE.Object3D[]): void { this.halos.meets = objects; }

  /** The brightest glowing parts, each as a lamp in its middle. */
  glowing(most: number): Glowing[] {
    const out = this.shining().map(({ box, matrix, colour, level }) => {
      const sphere = box.getBoundingSphere(new THREE.Sphere()).applyMatrix4(matrix);
      return { at: sphere.center, radius: sphere.radius, colour, level };
    });
    return out.sort((a, b) => b.level * b.radius ** 2 - a.level * a.radius ** 2).slice(0, most);
  }

  private shining(): Halo[] {
    const rows: Halo[] = [];
    for (const batch of this.materials.faces.solid.visible ? this.drawn() : []) {
      const level = Math.max(batch.glow, this.table.glowOf(batch.colour, batch.colour));
      if (level < HALO_FROM || !batch.shape) continue;
      const colour = batch.finish.ink ? Object.assign(new THREE.Color(batch.finish.ink), { a: 1 }) : this.table.solid(batch.colour);
      for (let slot = 0; slot < batch.count; slot++) {
        const seen = this.play?.get(batch.owners[slot] ?? '')?.opacity ?? 1;
        rows.push({ box: batch.shape.box, matrix: batch.matrixAt(slot, new THREE.Matrix4()), colour, level: level * seen });
      }
    }
    return rows;
  }

  private dropLooks(): void {
    for (const [key, list] of this.looks) {
      list.forEach((batch, i) => {
        batch.dispose();
        this.batches.delete(`${key}#${i}`);
      });
    }
    this.looks.clear();
    for (const g of this.shared.values()) for (const geometry of [g.faces, g.lines, g.optional]) geometry?.dispose();
    this.shared.clear();
  }

  setShift(shifts: Map<string, THREE.Vector3> | null, only: Set<string> | null, within: string | null = null, dim: Set<string> | null = null): void {
    this.shifts = shifts && shifts.size ? new Map([...shifts].map(([id, v]) => [id, new THREE.Matrix4().makeTranslation(v.x, v.y, v.z)])) : null;
    this.only = only;
    this.within = within;
    this.dim = dim && dim.size ? dim : null;
    this.refreshAll();
  }

  private unitOf(node: Node): string | null {
    if (!this.within) return node.pick;
    if (node.pick !== this.within) return null;
    const path = node.key.split('/');
    return path[path.indexOf(this.within) + 1] ?? null;
  }

  private keeps(node: Node): boolean {
    if (!this.only) return true;
    const unit = this.unitOf(node);
    return unit !== null && this.only.has(unit);
  }

  private shiftOf(node: Node): THREE.Matrix4 | undefined {
    if (!this.shifts) return undefined;
    const unit = this.unitOf(node);
    return unit === null ? undefined : this.shifts.get(unit);
  }

  picksOfStep(step: number): string[] {
    const out = new Set<string>();
    for (const node of this.nodes.values()) if (node.pick && node.step === step) out.add(node.pick);
    return [...out];
  }

  private poseOf(node: Node): THREE.Matrix4 {
    const played = this.play?.get(node.key);
    if (played) return played.matrix;
    const shift = this.shiftOf(node);
    if (shift) return this.posed.multiplyMatrices(shift, node.world);
    return node.pick && this.turned.has(node.pick) ? this.posed.multiplyMatrices(this.turn, node.world) : node.world;
  }

  setHover(id: string | null): void {
    if (id === this.hover) return;
    const old = this.hover;
    this.hover = id;
    if (old) this.refreshPick(old);
    if (id) this.refreshPick(id);
    this.changed();
  }

  setInk(ink: SceneInk): void {
    this.ink = ink;
    this.refreshAll();
  }

  reshape(): void {
    const parts = new Set([...this.batches.values()].map((batch) => batch.part));
    void Promise.all([...[...parts].map((part) => this.shapes.load(part)), this.tableReady]).then(() => {
      if (this.looks.size) {
        for (const node of this.nodes.values()) {
          if (node.batch?.look) this.hide(node);
          this.hideOutline(node);
        }
        this.dropLooks();
        this.refreshAll();
      }
      for (const batch of this.batches.values()) {
        const shape = this.shapeNow(batch.part);
        if (shape && shape !== batch.shape) batch.attach(shape, this.table);
      }
      this.changed();
    });
  }

  recolour(): void {
    if (this.looks.size) {
      for (const node of this.nodes.values()) {
        if (node.batch?.look) this.hide(node);
        this.hideOutline(node);
      }
      this.dropLooks();
      this.refreshAll();
    }
    for (const batch of this.batches.values()) batch.recolour(this.table);
    this.changed();
  }

  get selectionIds(): string[] {
    return [...this.selection];
  }

  pickOf(key: string): string | null {
    return this.nodes.get(key)?.pick ?? null;
  }

  /** The part a click may take: none for a frozen one, so the click goes on to what is behind it. */
  freeOf(key: string): string | null {
    const id = this.pickOf(key);
    return id && !this.isFrozen(id) ? id : null;
  }

  isFrozen(id: string | null): boolean {
    return id !== null && this.placements.get(id)?.frozen === true;
  }

  *drawn(): Iterable<Batch> {
    for (const batch of this.batches.values()) if (batch.look?.how !== 'outline') yield batch;
  }

  visibleBox(only?: Set<string>): THREE.Box3 {
    const box = new THREE.Box3();
    const part = new THREE.Box3();
    if (this.play && !only) {
      for (const key of this.play.keys()) {
        const node = this.nodes.get(key);
        if (node) box.union(this.boxOf(node));
      }
      return box;
    }
    for (const batch of this.batches.values()) {
      for (let slot = 0; slot < batch.count; slot++) {
        const node = this.nodes.get(batch.owners[slot] ?? '');
        if (!node) continue;
        if (only && !(node.pick && only.has(node.pick))) continue;
        if (batch.shape) box.union(part.copy(batch.shape.box).applyMatrix4(node.world));
        else box.expandByPoint(new THREE.Vector3().setFromMatrixPosition(node.world));
      }
    }
    return box;
  }

  hiddenBox(): THREE.Box3 {
    const box = new THREE.Box3();
    const part = new THREE.Box3();
    const point = new THREE.Vector3();
    for (const node of this.nodes.values()) {
      if (node.use || this.leftOut(node)) continue;
      if (!this.keeps(node)) continue;
      const shift = this.shiftOf(node);
      const world = shift ? new THREE.Matrix4().multiplyMatrices(shift, node.world) : node.world;
      const shape = this.shapes.get(node.part) ?? (this.shapes.failure(node.part) ? missingShape() : null);
      if (shape) box.union(part.copy(shape.box).applyMatrix4(world));
      else box.expandByPoint(point.setFromMatrixPosition(world));
    }
    return box;
  }

  dispose(): void {
    this.dropLooks();
    for (const batch of this.batches.values()) batch.dispose();
    this.batches.clear();
    this.nodes.clear();
    this.halos.dispose();
  }

  private readState(state: ViewState): void {
    const editing = state.editing?.map(lower).filter((name) => this.subs.has(name)) ?? [];
    const sub = state.submodel ? lower(state.submodel) : null;
    if (editing.length) this.top = editing[0] ?? this.main;
    else if (sub && this.subs.has(sub)) this.top = sub;
    else if (!this.subs.has(this.top)) this.top = this.main;
    this.edited = sub && this.subs.has(sub) ? sub : (editing[editing.length - 1] ?? this.top);
  }

  private listOf(name: string): Sub | undefined {
    return this.subs.get(lower(name));
  }

  private moveBetween(id: string, from: string | null, to: string | null): void {
    if (from) {
      const list = this.listOf(from)?.ids;
      const at = list?.indexOf(id) ?? -1;
      if (list && at >= 0) list.splice(at, 1);
    }
    const list = to ? this.listOf(to)?.ids : undefined;
    if (list && !list.includes(id)) list.push(id);
  }

  private rebuild(): void {
    this.dropLooks();
    for (const batch of this.batches.values()) batch.dispose();
    this.batches.clear();
    this.nodes.clear();
    this.byId.clear();
    this.byPick.clear();
    this.usesOf.clear();
    this.firstUse = null;
    const top = this.subs.get(this.top);
    if (top) this.expandSub(top, this.rootContext());
    this.tidy();
    this.changed();
  }

  /** Dresses every part anew, after a material was read again. */
  reskin(): void {
    if (this.surfaced) this.rebuild();
  }

  private get surfaced(): boolean {
    for (const batch of this.batches.values()) if (batch.finish.surface) return true;
    return false;
  }

  private rootContext(): Context {
    return { world: new THREE.Matrix4(), colour: MAIN_COLOUR, prefix: '', pick: null, hidden: false, finish: PLASTIC, step: null, stack: [this.top] };
  }

  private expandNew(p: ViewPlacement): void {
    const sub = p.submodel ? lower(p.submodel) : this.top;
    if (sub === this.top) this.expandOne(p, this.rootContext());
    for (const key of this.usesOf.get(sub) ?? []) {
      const use = this.nodes.get(key);
      if (use) this.expandOne(p, this.childContext(use, sub));
    }
  }

  private childContext(use: Node, sub: string): Context {
    return { world: use.world, colour: use.colour, prefix: use.key, pick: use.pick, hidden: use.hidden, finish: use.finish, step: use.step, stack: [...use.ctx.stack, sub] };
  }

  private expandSub(sub: Sub, ctx: Context): string[] {
    const keys: string[] = [];
    for (const id of sub.ids) {
      const p = this.placements.get(id);
      if (p) keys.push(this.expandOne(p, ctx));
    }
    return keys;
  }

  private useTarget(p: ViewPlacement, ctx: Context): Sub | null {
    const name = lower(p.part);
    const sub = this.subs.get(name) ?? this.subs.get(`${name}.ldr`) ?? null;
    if (!sub || ctx.stack.includes(lower(sub.name))) return null;
    return p.use === false ? null : sub;
  }

  private expandOne(p: ViewPlacement, ctx: Context): string {
    const key = ctx.prefix ? `${ctx.prefix}/${p.id}` : p.id;
    const inEdited = lower(p.submodel ?? this.top) === this.edited;
    const target = this.useTarget(p, ctx);
    const node: Node = {
      key,
      id: p.id,
      ctx,
      world: new THREE.Matrix4(),
      part: p.part,
      colour: p.colour === MAIN_COLOUR ? ctx.colour : p.colour,
      pick: ctx.pick ?? (inEdited ? p.id : null),
      hidden: ctx.hidden || p.hidden,
      finish: this.finishOf(p, ctx.finish),
      step: ctx.step ?? (inEdited ? p.step : null),
      use: target ? lower(target.name) : null,
      children: [],
      batch: null,
      slot: -1,
      outline: null,
      outlineSlot: -1,
    };
    node.world.multiplyMatrices(ctx.world, sceneMatrix(p.matrix, this.scratch));
    if (inEdited && this.firstUse === null) this.firstUse = ctx.prefix;
    this.nodes.set(key, node);
    this.index(this.byId, p.id, key);
    if (node.pick) this.index(this.byPick, node.pick, key);
    if (target) {
      this.index(this.usesOf, lower(target.name), key);
      node.children = this.expandSub(target, this.childContext(node, lower(target.name)));
    } else {
      this.show(node);
    }
    return key;
  }

  private patch(key: string, p: ViewPlacement): void {
    const node = this.nodes.get(key);
    if (!node) return;
    const target = this.useTarget(p, node.ctx);
    const wasUse = node.use;
    if (wasUse || target) {
      const ctx = node.ctx;
      const parent = this.parentOf(node);
      this.removeSubtree(key);
      const fresh = this.expandOne(p, ctx);
      if (parent) parent.children.push(fresh);
      return;
    }
    const colour = p.colour === MAIN_COLOUR ? node.ctx.colour : p.colour;
    const inEdited = lower(p.submodel ?? this.top) === this.edited;
    node.world.multiplyMatrices(node.ctx.world, sceneMatrix(p.matrix, this.scratch));
    node.hidden = node.ctx.hidden || p.hidden;
    node.step = node.ctx.step ?? (inEdited ? p.step : null);
    const finish = this.finishOf(p, node.ctx.finish);
    if (lower(p.part) !== lower(node.part) || colour !== node.colour || finishKey(finish) !== finishKey(node.finish)) {
      this.hide(node);
      node.part = p.part;
      node.colour = colour;
      node.finish = finish;
    }
    this.refresh(node);
  }

  /** The brighter glow wins, with its colour; a part's own material goes before the one of the submodel it is in. */
  private finishOf(p: ViewPlacement, outer: Finish): Finish {
    const glow = (p.glow ?? 0) / 100;
    const own = p.material ? this.surfaces.of(p.material) : null;
    if (glow <= outer.glow && !own) return outer;
    const lit = glow > outer.glow ? { glow, ink: p.glow_colour ?? '' } : { glow: outer.glow, ink: outer.ink };
    return { ...lit, surface: own ?? outer.surface };
  }

  /** Lets go of the batches, skins and textures of materials that no part wears any more. */
  private tidy(): void {
    const used = new Set<string>();
    for (const [key, batch] of this.batches) {
      const { surface } = batch.finish;
      if (!surface) continue;
      if (batch.count || batch.look) { used.add(surfaceKey(surface.spec)); continue; }
      batch.dispose();
      this.batches.delete(key);
    }
    for (const node of this.nodes.values()) if (node.finish.surface) used.add(surfaceKey(node.finish.surface.spec));
    this.materials.prune(used);
    this.surfaces.prune(used);
  }

  private parentOf(node: Node): Node | null {
    return node.ctx.prefix ? (this.nodes.get(node.ctx.prefix) ?? null) : null;
  }

  private removeSubtree(key: string): void {
    const node = this.nodes.get(key);
    if (!node) return;
    for (const child of node.children) this.removeSubtree(child);
    this.hide(node);
    this.hideOutline(node);
    this.nodes.delete(key);
    this.unindex(this.byId, node.id, key);
    if (node.pick) this.unindex(this.byPick, node.pick, key);
    if (node.use) this.unindex(this.usesOf, node.use, key);
    const parent = this.parentOf(node);
    if (parent) parent.children = parent.children.filter((k) => k !== key);
  }

  private index(map: Map<string, Set<string>>, id: string, key: string): void {
    let set = map.get(id);
    if (!set) map.set(id, (set = new Set()));
    set.add(key);
  }

  private unindex(map: Map<string, Set<string>>, id: string, key: string): void {
    const set = map.get(id);
    if (!set) return;
    set.delete(key);
    if (!set.size) map.delete(id);
  }

  private leftOut(node: Node): boolean {
    return this.alone && this.edited !== this.top && (node.pick === null || !node.key.startsWith(`${this.firstUse}/`));
  }

  private visible(node: Node): boolean {
    if (node.hidden) return false;
    if (this.leftOut(node)) return false;
    if (!this.keeps(node)) return false;
    if (this.play) {
      const played = this.play.get(node.key);
      return Boolean(played) && (played?.opacity ?? 1) > UNSEEN;
    }
    if (this.step !== null && node.step !== null && node.step > this.step) return false;
    return true;
  }

  private tints(node: Node): [Tint, Tint] {
    const bg = this.fadeInk ?? this.ink.background;
    const current = this.step ?? this.lastStep;
    const faded = (this.edited !== this.top && node.pick === null) || (this.dim !== null && this.dim.has(this.unitOf(node) ?? '')) || (this.fade && current !== null && node.step !== null && node.step < current);
    const played = this.play?.get(node.key);
    if (played) return [played.face ?? NONE, played.line ?? NONE];
    if (node.pick && this.dragged.has(node.pick)) return [[bg.r, bg.g, bg.b, LEFT_BEHIND], [bg.r, bg.g, bg.b, LEFT_BEHIND]];
    if (this.plain) return [faded ? [bg.r, bg.g, bg.b, FADE] : NONE, faded ? [bg.r, bg.g, bg.b, FADE] : NONE];
    if (this.clashing.has(node.id)) {
      const w = this.ink.blocked;
      return [[bg.r, bg.g, bg.b, CLASH_FACE], [w.r, w.g, w.b, 1]];
    }
    if (this.isFrozen(node.pick)) {
      const f = this.ink.frozen;
      return [[f.r, f.g, f.b, faded ? FADE : FROZEN_FACE], [f.r, f.g, f.b, 1]];
    }
    const face: Tint = faded ? [bg.r, bg.g, bg.b, FADE] : NONE;
    if (node.pick && this.selection.has(node.pick) && this.highlight !== 'off') {
      const s = this.ink.select;
      return [this.highlight === 'tint' ? [s.r, s.g, s.b, SELECT_FACE] : face, [s.r, s.g, s.b, 1]];
    }
    if (node.pick && node.pick === this.hover && this.highlight !== 'off') {
      const h = this.ink.hover;
      return [face, [h.r, h.g, h.b, HOVER_LINE]];
    }
    if (this.wire) {
      const c = this.table.solid(node.colour);
      return [face, [c.r, c.g, c.b, faded ? 0.45 : 1]];
    }
    return [face, faded ? [bg.r, bg.g, bg.b, FADE] : NONE];
  }

  private refresh(node: Node): void {
    if (node.use) {
      for (const child of node.children) {
        const c = this.nodes.get(child);
        if (c) this.refresh(c);
      }
      return;
    }
    if (this.play || node.outline) this.refreshOutline(node);
    if (!this.visible(node)) {
      this.hide(node);
      return;
    }
    if (node.batch && Boolean(node.batch.look) !== this.fades(node)) this.hide(node);
    if (!node.batch) {
      this.show(node);
      return;
    }
    const [face, line] = this.tints(node);
    node.batch.setMatrix(node.slot, this.poseOf(node));
    node.batch.setTint(node.slot, face, line);
    node.batch.setFade(node.slot, this.play?.get(node.key)?.opacity ?? 1);
    this.changed();
  }

  private shapeNow(part: string): PartShape | null {
    return this.shapes.get(part) ?? (this.shapes.failure(part) ? missingShape() : null);
  }

  private fades(node: Node): boolean {
    const played = this.play?.get(node.key);
    if (!played || !this.shapeNow(node.part)) return false;
    return (played.opacity ?? 1) < 1 || (!this.crowd && this.table.clear(node.colour));
  }

  private refreshOutline(node: Node): void {
    const tint = this.play?.get(node.key)?.outline;
    const shape = tint && tint[3] > UNSEEN && !node.hidden && !this.leftOut(node) ? this.shapeNow(node.part) : null;
    if (!tint || !shape) { this.hideOutline(node); return; }
    if (node.outline) { node.outline.setTint(node.outlineSlot, NONE, tint); return; }
    node.outline = this.lookFor(node, 'outline', shape);
    node.outlineSlot = node.outline.add(node.key, node.world, NONE, tint);
  }

  private hideOutline(node: Node): void {
    const batch = node.outline;
    if (!batch) return;
    const moved = batch.remove(node.outlineSlot);
    const other = moved ? this.nodes.get(moved) : undefined;
    if (other) other.outlineSlot = node.outlineSlot;
    node.outline = null;
    node.outlineSlot = -1;
  }

  private lookFor(node: Node, how: BatchLook['how'], shape: PartShape): Batch {
    const like = `${lower(node.part)}|${node.colour}|${finishKey(node.finish)}`;
    const key = `${like}|${how}`;
    let list = this.looks.get(key);
    if (!list) this.looks.set(key, (list = []));
    const free = how === 'outline' || this.crowd ? list[0] : list.find((b) => !b.count);
    if (free) return free;
    let geometry = this.shared.get(like);
    if (!geometry) this.shared.set(like, (geometry = sharedGeometry(shape, node.colour, this.table, node.finish)));
    const batch = new Batch(node.part, node.colour, this.root, this.materials, this.materials.fadeFaces, this.materials.fadeLines, { how, geometry }, node.finish);
    batch.showLines(how === 'outline' || this.lines);
    batch.setWide(this.wide);
    batch.attach(shape, this.table);
    this.batches.set(`${key}#${list.length}`, batch);
    list.push(batch);
    return batch;
  }

  private refreshPick(id: string): void {
    for (const key of this.byPick.get(id) ?? []) {
      const node = this.nodes.get(key);
      if (node) this.refresh(node);
    }
  }

  private refreshAll(): void {
    for (const node of this.nodes.values()) if (!node.use) this.refresh(node);
    this.changed();
  }

  private show(node: Node): void {
    if (node.batch || !this.visible(node)) return;
    const shape = this.fades(node) ? this.shapeNow(node.part) : null;
    const batch = shape ? this.lookFor(node, 'fade', shape) : this.batchFor(node.part, node.colour, node.finish, this.seeThrough(node));
    const [face, line] = this.tints(node);
    node.batch = batch;
    node.slot = batch.add(node.key, this.poseOf(node), face, line, this.play?.get(node.key)?.opacity ?? 1);
    this.changed();
  }

  private hide(node: Node): void {
    const batch = node.batch;
    if (!batch) return;
    const moved = batch.remove(node.slot);
    if (moved) {
      const other = this.nodes.get(moved);
      if (other) other.slot = node.slot;
    }
    node.batch = null;
    node.slot = -1;
    this.changed();
  }

  private batchFor(part: string, colour: number, finish: Finish, see = false): Batch {
    const key = `${lower(part)}|${colour}|${finishKey(finish)}${see ? '|see' : ''}`;
    let batch = this.batches.get(key);
    if (batch) return batch;
    batch = new Batch(part, colour, this.root, this.materials, see ? this.materials.ghostFaces : this.materials.faces, this.materials.lines, null, finish);
    batch.showLines(this.lines);
    batch.setWide(this.wide);
    this.batches.set(key, batch);
    const made = batch;
    void Promise.all([this.shapes.load(part), this.tableReady]).then(([shape]) => {
      if (this.batches.get(key) !== made) return;
      made.attach(shape ?? missingShape(), this.table);
      this.changed();
    });
    return batch;
  }
}
