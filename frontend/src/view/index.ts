import * as THREE from 'three';
import './viewport.css';
import { onReturn } from '../io/live';
import { gridOver, tileBackdrop } from './backdrop';
import { CameraRig } from './camera';
import { bindCameraLink } from './camera-link';
import { cameraMoved, clickPart, doubleClickEmpty, dropPort, hidePort, openMenuAt, type DropPort } from './click-hub';
import { holdingCopies } from './drag-hub';
import { ColourTable } from './colours';
import { bindExtras } from './extras';
import { DISPLAY, type GhostSpec, type PointerPhase, type PointerRay, type ViewChanges, type ViewColour, type ViewDisplay, type ViewDoc, type ViewName } from './doc-types';
import { FrameGuide, shareFrameGuide } from './frame-guide';
import { Gestures, type Mods } from './gestures';
import { Ghost } from './ghost';
import { Ground } from './ground';
import { makeLights } from './lights';
import { Materials, setEdgeInk } from './materials';
import { ModelScene } from './model-scene';
import { Pace } from './pace';
import { Realism } from './realistic';
import { SceneLights, shareSceneLights } from './scene-lights';
import { aimOf } from './named-views';
import { groundHit, pickBox, pickRay, type Hit, type ScreenRect } from './pick';
import { setSmoothShading } from './part-shape';
import { setPen, setPenScale } from './wide-lines';
import { ShapeStore } from './shapes';
import type { EnvSource } from './environment';
import { shareSurfaces } from './surface-hub';
import { Surfaces, type SurfaceSource } from './surface';
import { Thumbnails } from './thumbnails';
import { readInk } from './tokens';
import { byFinger, nearReach } from './touch-hub';
import { pivotAlone } from './turn-hub';
import { attachDial } from './turn-wire';
import { MoveHandles } from './move-handles';
import { SceneObjects } from './scene-objects';
import { attachJoystick } from './joystick';
import { JoinMarks, joinPort, ringPort } from './join-marks';
import { attachPathEdit } from './path-edit';
import { attachFlexEdit } from './flex-edit';
import { SceneTools, TOOL_HANDLE, type ToolHost } from './scene-tool';
import { onCubeSpot } from './spot';
import { othersOf, paneRects, passiveRig, ViewCube, type CubeWords, type Layout, type Pane, type Rect } from './panes';

export type { CubeWords, Layout } from './panes';
export { LAYOUTS } from './panes';

const EDGE_INK: Record<string, string | null> = { part: null, black: '#000000', grey: '#6b7077', white: '#ffffff' };
const CUBE_WORDS: CubeWords = { label: 'View cube', look: 'Look from here', faces: { front: 'Front', back: 'Back', left: 'Left', right: 'Right', top: 'Top', bottom: 'Bottom' } };

export type { GhostSpec, PointerPhase, PointerRay, ViewChanges, ViewColour, ViewDisplay, ViewDoc, ViewName } from './doc-types';
export { missingTokens } from './tokens';

const pickMode = (mods: Mods): 'set' | 'add' | 'toggle' => (mods.toggle ? 'toggle' : mods.shift ? 'add' : 'set');

export interface ViewportDeps {
  fetchMesh(part: string): Promise<ArrayBuffer>;
  surfaces: SurfaceSource;
  environment(id: string): Promise<EnvSource>;
  colours(): Promise<ViewColour[]>;
  onPick(ids: string[], mode: 'set' | 'add' | 'toggle'): void;
  onHover(id: string | null): void;
  onPointer(ray: PointerRay, phase: PointerPhase): void;
  onLost?(): void;
  layout?: Layout;
  cube?: CubeWords;
}

export interface Viewport {
  setDoc(doc: ViewDoc): void;
  applyChanges(changes: ViewChanges): void;
  setSelection(ids: string[]): void;
  setOverlaps(ids: string[]): void;
  setStep(index: number | null): void;
  setGhost(g: GhostSpec | null): void;
  fit(): void;
  setView(name: ViewName): void;
  setLayout(layout: Layout): void;
  layout(): Layout;
  setDisplay(display: ViewDisplay): void;
  setAlone(on: boolean): void;
  alone(): boolean;
  onLayout(fn: (layout: Layout) => void): void;
  facing(): { right: number[]; into: number[] };
  thumbnail(part: string, colour: number, px: number): Promise<string>;
  refreshColours(): void;
  refreshShapes(): void;
  resize(): void;
  dispose(): void;
}

const SCENE_HANDLE = 2 * TOOL_HANDLE;
const STUCK_MS = 1000;
const LOST_MS = 4000;
const OPENING_MS = 900;
const PART_REACH = 40;
const EMPTY_PLATE = new THREE.Box3(new THREE.Vector3(-320, 0, -320), new THREE.Vector3(320, 8, 320));

export function createViewport(host: HTMLElement, deps: ViewportDeps): Viewport {
  host.classList.add('fb-view-host');
  host.dataset.layout = 'single';
  const gl = document.createElement('canvas');
  gl.className = 'fb-view-gl';
  const canvas = document.createElement('div');
  canvas.className = 'fb-view-canvas';
  canvas.tabIndex = -1;
  canvas.setAttribute('aria-label', 'Model view');
  const boxEl = document.createElement('div');
  boxEl.className = 'fb-view-box';
  boxEl.hidden = true;
  canvas.append(boxEl);
  host.append(gl, canvas);

  let ink = readInk(host);
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.background = ink.background.clone();

  const table = new ColourTable();
  const tableReady = deps.colours().then((rows) => table.load(rows), () => undefined);
  const shapes = new ShapeStore(deps.fetchMesh);
  const materials = new Materials();
  const rig = new CameraRig();
  const lights = makeLights();
  const ground = new Ground(ink);
  let frame = 0;
  let frameAsked = 0;
  let boundsDirty = true;
  let heldUntil = 0;
  const invalidate = (): void => {
    const now = performance.now();
    if (frame && now - frameAsked > STUCK_MS) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    if (frame) return;
    frameAsked = now;
    frame = requestAnimationFrame(draw);
  };
  const touched = (): void => {
    boundsDirty = true;
    scenes.moved();
    invalidate();
  };
  const surfaces = new Surfaces(deps.surfaces, Math.min(8, renderer.capabilities.getMaxAnisotropy()), invalidate);
  const model = new ModelScene(shapes, table, materials, ink, touched, tableReady, surfaces);
  const ghost = new Ghost(shapes, table, materials, ink, invalidate, tableReady);
  const thumbs = new Thumbnails((part) => shapes.load(part), table, materials, tableReady);
  scene.add(lights.group, ground.mesh, model.root, ghost.group);
  const pace = new Pace(model, rig, invalidate);
  const marks: THREE.Object3D[] = [ghost.group];
  scene.onBeforeRender = (_renderer, _scene, camera) => model.arrange(camera);
  const bounds = new THREE.Box3().copy(EMPTY_PLATE);
  const scenes = new SceneLights({
    renderer, scene, rig: lights, model: model.root, surfaces,
    environment: (id) => deps.environment(id), glowing: (most) => model.glowing(most), redraw: () => paintBackground(),
  });
  scene.add(scenes.group);
  model.haloMeets([scenes.stage.mesh]);
  const real = new Realism({ renderer, scene, materials, lights, scenes });

  function draw(): void {
    frame = 0;
    if (performance.now() < heldUntil) return;
    tools.before();
    pace.before(performance.now());
    if (renderer.getPixelRatio() !== Math.min(window.devicePixelRatio || 1, 2)) resize();
    if (boundsDirty) {
      boundsDirty = false;
      const box = model.visibleBox();
      bounds.copy(box.isEmpty() ? EMPTY_PLATE : box);
      real.setBounds(bounds);
      const reach = tools.reach(model.playReach ?? bounds);
      for (const p of panes) {
        p.rig.setBounds(reach);
        if (p.auto && p.rig !== rig) {
          const aim = aimOf(p.auto);
          p.rig.look(aim.from, aim.up, frameBox(), false);
        }
      }
    }
    if (!handles.held && !dial.held()) {
      const room = Math.min(handles.roomFor(), dial.roomFor());
      handles.fit(room);
      dial.fit(room);
    }
    const several = panes.length > 1;
    objects.frame();
    const marksShown = marks.map((o) => o.visible);
    if (model.playing) for (const o of marks) o.visible = false;
    const dialShown = dial.group.visible;
    const handlesShown = handles.group.visible;
    const objectsShown = objects.group.visible;
    const arrowsShown = objects.handles.group.visible;
    const led = tools.leads();
    renderer.setScissorTest(false);
    if (several) {
      renderer.setClearColor(ink.grid, 1);
      renderer.clear();
    }
    renderer.setScissorTest(several);
    setPenScale(renderer.getPixelRatio());
    const unlight = scenes.prepare(bounds, { depth: real.on });
    for (const p of panes) {
      const r = p.rect;
      const live = p.rig === rig;
      renderer.setViewport(r.x, fullHeight - r.y - r.h, r.w, r.h);
      renderer.setScissor(r.x, fullHeight - r.y - r.h, r.w, r.h);
      dial.group.visible = live && dialShown && !led;
      handles.group.visible = live && handlesShown && !led;
      objects.group.visible = live && objectsShown;
      objects.handles.group.visible = live && arrowsShown && !led;
      ground.follow(p.rig.target, p.rig.camera, p.rig.distance);
      lights.aim(p.rig.camera, p.rig.target);
      const cut = live ? guide.rect() : null;
      if (scenes.backdrop()) tileBackdrop(scene.background, cut && { width: cut.w, height: cut.h, x: -cut.x, y: -cut.y, w: r.w, h: r.h });
      if (real.on) real.render(p.rig.camera, r.x, fullHeight - r.y - r.h, r.w, r.h);
      else {
        const ratio = renderer.getPixelRatio();
        const unmirror = scenes.mirror(p.rig.camera, { x: Math.round(r.x * ratio), y: Math.round((fullHeight - r.y - r.h) * ratio), w: Math.round(r.w * ratio), h: Math.round(r.h * ratio) });
        renderer.render(scene, p.rig.camera);
        unmirror();
      }
      tools.draw(renderer, p.rig.camera, r.w, r.h, live, !real.on);
      p.cube.turn(p.rig.camera);
    }
    unlight();
    marks.forEach((o, i) => { o.visible = marksShown[i] ?? true; });
    renderer.setScissorTest(false);
    tools.after();
  }

  let pose = '';
  const link = bindCameraLink({ rig, size: () => ({ width, height }), placed: () => { interacted = true; } });
  rig.onChange = () => {
    invalidate();
    link.changed();
    const c = rig.camera;
    const now = [c.type, ...c.position.toArray(), ...c.quaternion.toArray(), c.zoom].join(',');
    if (now === pose) return;
    pose = now;
    cameraMoved();
  };
  let width = 1;
  let height = 1;
  let fullWidth = 1;
  let fullHeight = 1;
  let layout: Layout = 'single';
  const guide = new FrameGuide({ canvas, rig, size: () => ({ width, height }) });
  const panes: Pane[] = [];
  const layoutWatchers = new Set<(l: Layout) => void>();
  const cubeWords = deps.cube ?? CUBE_WORDS;
  const cubeAt = (index: number) => (from: THREE.Vector3, up: THREE.Vector3): void => {
    const p = panes[index];
    if (!p) return;
    activate(p);
    interacted = true;
    rig.look(from, up, frameBox(), true);
  };
  const makePane = (rect: Rect, own: CameraRig, auto: ViewName | null): Pane => {
    const index = panes.length;
    const cube = new ViewCube(cubeWords, cubeAt(index));
    const cover = document.createElement('div');
    cover.className = 'fb-view-pane';
    cover.hidden = own === rig;
    cover.addEventListener('pointerdown', (e) => {
      const p = panes[index];
      if (!p || e.button !== 0) return;
      e.preventDefault();
      activate(p);
    });
    host.append(cover, cube.el);
    return { rect, rig: own, auto, cube, cover };
  };
  const placeRect = (node: HTMLElement, r: Rect): void => {
    node.style.transform = `translate(${r.x}px, ${r.y}px)`;
    node.style.width = `${r.w}px`;
    node.style.height = `${r.h}px`;
  };
  const activate = (p: Pane): void => {
    const was = panes.find((q) => q.rig === rig);
    if (!was || was === p) return;
    const mine = rig.pose();
    const theirs = p.rig.pose();
    const other = p.rig;
    other.place(mine, false);
    was.rig = other;
    was.auto = null;
    p.rig = rig;
    p.auto = null;
    rig.place(theirs, false);
    arrange();
  };
  const arrange = (): void => {
    const rects = paneRects(layout, fullWidth, fullHeight);
    rects.forEach((r, i) => {
      const p = panes[i];
      if (!p) return;
      p.rect = r;
      p.rig.size(r.w, r.h);
      p.cover.hidden = p.rig === rig;
      if (!p.cover.hidden) placeRect(p.cover, r);
      p.cube.place(r);
      if (p.rig === rig) {
        width = r.w;
        height = r.h;
        placeRect(canvas, r);
      }
    });
    guide.layout();
    invalidate();
  };
  const offCube = onCubeSpot(() => { for (const p of panes) p.cube.place(p.rect); });
  const setLayout = (next: Layout): void => {
    if (next === layout && panes.length) return;
    if (panes[0]) activate(panes[0]);
    const live = panes.find((p) => p.rig === rig);
    for (const p of panes) if (p !== live) { p.cover.remove(); p.cube.dispose(); }
    for (const p of panes) if (p === live) p.cube.dispose();
    live?.cover.remove();
    panes.length = 0;
    layout = next;
    host.dataset.layout = next;
    const rects = paneRects(next, fullWidth, fullHeight);
    panes.push(makePane(rects[0] as Rect, rig, null));
    othersOf(next).forEach((name, i) => {
      const r = rects[i + 1] as Rect;
      const own = passiveRig(name, frameBox(), r);
      own.onChange = invalidate;
      panes.push(makePane(r, own, name));
    });
    boundsDirty = true;
    arrange();
    for (const fn of layoutWatchers) fn(next);
  };
  const resize = (): void => {
    const wide = Math.max(1, host.clientWidth);
    const tall = Math.max(1, host.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (panes.length && wide === fullWidth && tall === fullHeight && renderer.getPixelRatio() === ratio) return;
    fullWidth = wide;
    fullHeight = tall;
    heldUntil = 0;
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    renderer.setSize(fullWidth, fullHeight, false);
    if (panes.length) arrange();
    else { width = fullWidth; height = fullHeight; rig.size(width, height); invalidate(); }
  };
  resize();
  rig.look(aimOf('iso').from, aimOf('iso').up, EMPTY_PLATE, false);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  window.addEventListener('resize', resize);
  const restored = (): void => {
    boundsDirty = true;
    invalidate();
  };
  gl.addEventListener('webglcontextrestored', restored);
  let lostTimer = 0;
  const watchLost = (): void => {
    if (lostTimer || document.visibilityState !== 'visible' || !renderer.getContext().isContextLost()) return;
    lostTimer = window.setTimeout(() => {
      lostTimer = 0;
      if (document.visibilityState === 'visible' && renderer.getContext().isContextLost()) deps.onLost?.();
    }, LOST_MS);
  };
  gl.addEventListener('webglcontextlost', watchLost);
  const woken = onReturn(() => {
    if (frame) cancelAnimationFrame(frame);
    if (hoverFrame) cancelAnimationFrame(hoverFrame);
    frame = hoverFrame = 0;
    if (host.clientWidth !== fullWidth || host.clientHeight !== fullHeight) resize();
    invalidate();
    watchLost();
  });

  const ray = new THREE.Ray();
  const hitAt = (x: number, y: number): Hit | null => pickRay(rig.ray(x, y, ray), model.drawn(), (key) => model.freeOf(key));
  const surfaceAt = (x: number, y: number): Hit | null => pickRay(rig.ray(x, y, ray), model.drawn(), (key) => model.pickOf(key));
  const pointAt = (x: number, y: number): THREE.Vector3 | null => surfaceAt(x, y)?.point ?? groundHit(rig.ray(x, y, ray));
  const frozenAt = (x: number, y: number): string | null => {
    const front = surfaceAt(x, y)?.id ?? null;
    return model.isFrozen(front) ? front : null;
  };

  let hoverAt: { x: number; y: number } | null = null;
  let hoverFrame = 0;
  let hovered: string | null = null;
  const setHovered = (id: string | null): void => {
    if (id === hovered) return;
    hovered = id;
    model.setHover(id);
    deps.onHover(id);
  };
  const hoverNow = (): void => {
    hoverFrame = 0;
    if (!hoverAt) return;
    setHovered(hitAt(hoverAt.x, hoverAt.y)?.id ?? null);
    ringPort()?.hover(rayOf(hoverAt.x, hoverAt.y));
  };

  const showBox = (rect: ScreenRect | null, touch: boolean): void => {
    boxEl.hidden = !rect;
    if (!rect) return;
    boxEl.toggleAttribute('data-touch', touch);
    boxEl.style.transform = `translate(${rect.x0}px, ${rect.y0}px)`;
    boxEl.style.width = `${rect.x1 - rect.x0}px`;
    boxEl.style.height = `${rect.y1 - rect.y0}px`;
  };
  let boxStartX = 0;
  const drags = Ghost.many(shapes, table, materials, () => ink, invalidate, tableReady);
  scene.add(drags.group);
  const dial = attachDial({ host, canvas, scene, rig, model, ink, size: () => ({ width, height }), invalidate });
  const handles = new MoveHandles({ scene, canvas, rig, model, ink, size: () => ({ width, height }), invalidate });
  const objects = new SceneObjects({ scene, canvas, rig, model, ink, size: () => ({ width, height }), surfaceAt: (x, y) => surfaceAt(x, y)?.point ?? null, invalidate });
  const stick = attachJoystick(host, { orbit: (dx, dy) => rig.orbit(dx, dy), invalidate });
  const joins = new JoinMarks(ink, invalidate);
  scene.add(joins.group);
  marks.push(drags.group, dial.group, handles.group, joins.group, objects.group, objects.handles.group);
  const tools = new SceneTools();
  const toolHost: ToolHost = {
    renderer, scene, host, canvas, rig, model, lights, ground, invalidate, touched,
    ink: () => ink,
    size: () => ({ width, height }),
    whole: () => ({ width: fullWidth, height: fullHeight }),
    box: () => frameBox(),
    aids: () => [ghost.group, dial.group, handles.group, joins.group, drags.group],
  };
  tools.add(attachPathEdit(toolHost));
  tools.add(attachFlexEdit(toolHost));
  const rayOf = (x: number, y: number): PointerRay => {
    rig.ray(x, y, ray);
    return { origin: [ray.origin.x, ray.origin.y, ray.origin.z], dir: [ray.direction.x, ray.direction.y, ray.direction.z] };
  };

  const gestures = new Gestures(canvas, {
    partAt: (x, y) => (ghost.active || joinPort() ? null : hitAt(x, y)?.id ?? null),
    ringAt: (x, y) => (ghost.active || model.playing || tools.leads() ? null : dial.ringAt(x, y)),
    turnsView: () => tools.leads() || pivotAlone(),
    handleAt: (x, y) => {
      if (!ghost.active && !model.playing && tools.hit(x, y)) return TOOL_HANDLE;
      if (tools.leads()) return null;
      const near = ghost.active || model.playing ? null : handles.nearest(x, y);
      const mine = ghost.active || model.playing ? null : objects.handleAt(x, y);
      if (mine && (!near || mine.away <= near.away)) return SCENE_HANDLE + mine.index;
      if (!near) return null;
      return near.away > nearReach() && dial.ringAway(x, y) < near.away ? null : near.index;
    },
    byFinger,
    handle: (phase, index, x, y) => {
      if (index === TOOL_HANDLE) return tools.handle(phase, x, y);
      if (phase === 'tap') return false;
      const held = index >= SCENE_HANDLE ? objects.handles : handles;
      if (phase === 'begin') return held.begin(index % SCENE_HANDLE, x, y);
      if (phase === 'move') held.move(x, y);
      else if (phase === 'drop') held.drop();
      else held.cancel();
      return true;
    },
    turn: (phase, ring, x, y, free) => dial.turn(phase, ring, x, y, free),
    rayAt: (x, y) => {
      rig.ray(x, y, ray);
      return { origin: [ray.origin.x, ray.origin.y, ray.origin.z], dir: [ray.direction.x, ray.direction.y, ray.direction.z] };
    },
    showDrag: (ghosts, moving) => {
      drags.set(ghosts);
      model.setDragged(ghosts && moving ? ghosts.map((g) => g.id) : []);
    },
    orbit: (dx, dy) => rig.orbit(dx, dy),
    pan: (dx, dy) => rig.pan(dx, dy),
    zoomAt: (factor, x, y) => {
      rig.zoom(factor, pointAt(x, y));
      if (ghost.active) return;
      hoverAt = { x, y };
      if (!hoverFrame) hoverFrame = requestAnimationFrame(hoverNow);
    },
    focusAt: (x, y) => {
      const point = pointAt(x, y);
      if (point) rig.focusOn(point, true);
    },
    click: (x, y, mods: Mods) => {
      const joining = !mods.shift && !mods.toggle ? joinPort() : null;
      if (joining) { joining.click(rayOf(x, y)); return; }
      const hit = hitAt(x, y);
      if (hit && !mods.toggle && clickPart(hit.id, mods.shift)) return;
      if (hit) deps.onPick([hit.id], pickMode(mods));
      else if (!mods.shift && !mods.toggle) {
        objects.pressedNothing();
        deps.onPick([], 'set');
      }
    },
    boxing: (rect) => {
      if (rect && boxEl.hidden) boxStartX = rect.x0;
      showBox(rect, !!rect && (rect.x0 < boxStartX || hidePort() !== null));
    },
    box: (rect, whollyInside, mods) => {
      const hider = mods.shift || mods.toggle ? null : hidePort();
      const ids = pickBox(rect, whollyInside && !hider, model.drawn(), (key) => model.freeOf(key), rig.camera, width, height);
      if (hider) {
        if (ids.length) hider.hide(ids);
        return;
      }
      deps.onPick(ids, pickMode(mods));
    },
    menu: (x, y, clientX, clientY) => {
      openMenuAt({ id: ghost.active ? null : hitAt(x, y)?.id ?? null, frozen: ghost.active ? null : frozenAt(x, y), clientX, clientY, from: canvas });
    },
    hover: (x, y) => {
      tools.hover(x, y);
      hoverAt = { x, y };
      if (!hoverFrame) hoverFrame = requestAnimationFrame(hoverNow);
    },
    leave: () => {
      hoverAt = null;
      setHovered(null);
      tools.leave();
      ringPort()?.leave();
      ghost.setInside(false);
    },
    enter: () => ghost.setInside(true),
    placing: () => ghost.active,
    place: (x, y, phase) => {
      rig.ray(x, y, ray);
      deps.onPointer({ origin: [ray.origin.x, ray.origin.y, ray.origin.z], dir: [ray.direction.x, ray.direction.y, ray.direction.z] }, phase);
    },
  });

  const carrying = (e: DragEvent): DropPort | null => {
    const port = dropPort();
    return port && !ghost.active && e.dataTransfer?.types.includes(port.type) ? port : null;
  };
  const dragOver = (e: DragEvent): void => {
    if (!carrying(e) || !e.dataTransfer) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const dropped = (e: DragEvent): void => {
    const port = carrying(e);
    const part = port ? e.dataTransfer?.getData(port.type) : '';
    if (!port || !part) return;
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    rig.ray(e.clientX - r.left, e.clientY - r.top, ray);
    port.place(part, { origin: [ray.origin.x, ray.origin.y, ray.origin.z], dir: [ray.direction.x, ray.direction.y, ray.direction.z] });
  };
  canvas.addEventListener('dragover', dragOver);
  canvas.addEventListener('drop', dropped);
  const doubled = (e: MouseEvent): void => {
    if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || ghost.active || holdingCopies()) return;
    const r = canvas.getBoundingClientRect();
    if (!surfaceAt(e.clientX - r.left, e.clientY - r.top)) doubleClickEmpty();
  };
  canvas.addEventListener('dblclick', doubled);

  let display: ViewDisplay = { ...DISPLAY };
  let gradient: THREE.CanvasTexture | null = null;
  const paintBackground = (): void => {
    gradient?.dispose();
    gradient = null;
    const backdrop = scenes.backdrop();
    ground.setInk(backdrop ? { ...ink, ...gridOver(backdrop.floor) } : ink, backdrop !== null);
    if (backdrop) scene.background = backdrop.texture;
    else if (display.background === 'white') scene.background = new THREE.Color(0xffffff);
    else if (display.background === 'solid') scene.background = new THREE.Color(display.colour);
    else if (display.background === 'gradient') {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 256;
      const g = c.getContext('2d');
      if (g) {
        const fill = g.createLinearGradient(0, 0, 0, 256);
        const top = new THREE.Color(display.colour);
        fill.addColorStop(0, `#${top.getHexString()}`);
        const bottom = display.colour2 && display.colour2 !== 'auto' ? new THREE.Color(display.colour2) : top.clone().lerp(new THREE.Color(0x000000), 0.65);
        fill.addColorStop(1, `#${bottom.getHexString()}`);
        g.fillStyle = fill;
        g.fillRect(0, 0, 2, 256);
      }
      gradient = new THREE.CanvasTexture(c);
      gradient.colorSpace = THREE.SRGBColorSpace;
      scene.background = gradient;
    } else scene.background = ink.background.clone();
    invalidate();
  };
  let choosing = false;
  const markSelected = (): void => {
    const edges = display.style !== 'shaded';
    model.setHighlight(choosing && display.highlight === 'tint' ? (edges ? 'outline' : 'off') : display.highlight === 'outline' && !edges ? 'tint' : display.highlight);
  };
  const setDisplay = (next: ViewDisplay): void => {
    display = { ...next };
    paintBackground();
    const edges = display.style !== 'shaded';
    model.showLines(edges);
    materials.setLook(display.style !== 'wireframe', display.style === 'xray' ? 0.28 : 1);
    model.setWire(display.style === 'wireframe');
    lights.preset(display.style === 'flat' ? 'flat' : display.lighting, (display.brightness ?? 100) / 100);
    markSelected();
    setEdgeInk(EDGE_INK[display.edges] ?? null);
    setPen((display.edge_width ?? 100) / 100);
    model.setWideLines((display.edge_width ?? 100) > 100);
    ground.setLook({
      colour: display.grid_colour && display.grid_colour !== 'theme' ? display.grid_colour : null,
      strength: (display.grid_strength ?? 100) / 100,
      majorStuds: display.grid_major ?? 10,
      fill: display.ground ? display.ground_colour : null,
    });
    ground.show(display.grid, display.axes);
    host.dataset.cube = display.cube === false ? 'off' : 'on';
    setSmoothShading(display.smooth !== false);
    real.set(display.realistic === true, display.realistic_quality ?? 'medium');
    invalidate();
  };

  const themeWatch = new MutationObserver(() => {
    ink = readInk(host);
    paintBackground();
    model.setInk(ink);
    ghost.setInk(ink);
    handles.setInk(ink);
    objects.setInk(ink);
    joins.setInk(ink);
    tools.ink(ink);
    invalidate();
  });
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });

  const frameBox = (): THREE.Box3 => {
    const box = model.visibleBox();
    if (!box.isEmpty()) return box;
    const hidden = model.hiddenBox();
    return hidden.isEmpty() ? EMPTY_PLATE : hidden;
  };

  let fresh = true;
  let interacted = false;
  setLayout(deps.layout ?? 'single');
  canvas.addEventListener('pointerdown', () => { interacted = true; });
  canvas.addEventListener('wheel', () => { interacted = true; }, { passive: true });

  let opening = 0;
  const fitWhenLoaded = (doc: ViewDoc, ask: boolean): void => {
    const mine = ++opening;
    const parts = new Set<string>();
    for (const sub of [doc.model.main, ...doc.model.submodels]) for (const p of sub.placements ?? []) if (!p.use) parts.add(p.part);
    if (ask) link.hold();
    const kept = ask ? link.opening(doc.path ?? null) : Promise.resolve(null);
    const show = (): void => { heldUntil = 0; invalidate(); };
    let framed = false;
    heldUntil = performance.now() + OPENING_MS;
    window.setTimeout(() => {
      if (mine !== opening || framed) return;
      if (!interacted) rig.look(aimOf('iso').from, aimOf('iso').up, frameBox().clone().expandByScalar(PART_REACH), false);
      show();
    }, OPENING_MS);
    void kept.then((p) => { if (p && mine === opening && !interacted) link.place(p, false); });
    void Promise.allSettled([...[...parts].map((part) => shapes.load(part)), model.ready(), kept]).then(() => {
      if (mine !== opening) return;
      framed = true;
      if (!interacted) rig.look(aimOf('iso').from, aimOf('iso').up, frameBox(), false);
      link.arm();
      show();
    });
  };

  bindExtras({
    renderer, scene, rig, model, ground, lights, scenes, table,
    smooth: () => display.smooth !== false,
    hide: marks,
    ink: () => ink,
    fullBox: () => model.hiddenBox(),
    redraw: touched,
    relight: () => lights.preset(display.style === 'flat' ? 'flat' : display.lighting, (display.brightness ?? 100) / 100),
    size: () => ({ width, height }),
    frame: (box) => rig.frame(box, null, true),
  });

  shareSceneLights(scenes);
  shareSurfaces({
    load: (id) => surfaces.load(id),
    forget: (id) => { surfaces.forget(id); model.reskin(); scenes.refresh(); },
    preview: (was, next) => { surfaces.of(was).lie(next); invalidate(); },
    choosing: (on) => { choosing = on; markSelected(); },
  });
  shareFrameGuide(guide);

  let shownPath: string | null | undefined;
  const setDoc = (doc: ViewDoc): void => {
    const wasEmpty = model.visibleBox().isEmpty();
    const opened = doc.path !== shownPath;
    shownPath = doc.path;
    model.setDoc(doc);
    if (fresh || wasEmpty || opened) {
      const ask = fresh || opened;
      fresh = false;
      interacted = false;
      fitWhenLoaded(doc, ask);
    }
  };

  return {
    setDoc,
    applyChanges(changes) {
      if (changes.reset && changes.doc) setDoc(changes.doc);
      else model.applyChanges(changes);
    },
    setSelection(ids) {
      model.setSelection(ids);
    },
    setOverlaps(ids) {
      model.setOverlaps(ids);
    },
    setStep(index) {
      model.setStep(index);
    },
    setAlone(on) {
      model.setAlone(on);
      rig.frame(frameBox(), null, true);
    },
    alone: () => model.isAlone,
    setGhost(g) {
      ghost.set(g);
      invalidate();
    },
    fit() {
      rig.frame(frameBox(), null, true);
    },
    setView(name) {
      interacted = true;
      const aim = aimOf(name);
      rig.look(aim.from, aim.up, frameBox(), true);
    },
    setLayout,
    layout: () => layout,
    setDisplay,
    onLayout(fn) {
      layoutWatchers.add(fn);
    },
    facing() {
      return { right: rig.right.toArray(), into: rig.forward.add(rig.up).toArray() };
    },
    thumbnail(part, colour, px) {
      return thumbs.get(part, colour, px);
    },
    refreshColours() {
      void deps.colours().then((rows) => {
        table.load(rows);
        model.recolour();
      }, () => undefined);
    },
    refreshShapes() {
      shapes.forget();
      thumbs.forget();
      model.reshape();
    },
    resize,
    dispose() {
      if (frame) cancelAnimationFrame(frame);
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      rig.stop();
      pace.dispose();
      link.dispose();
      observer.disconnect();
      window.removeEventListener('resize', resize);
      gl.removeEventListener('webglcontextrestored', restored);
      gl.removeEventListener('webglcontextlost', watchLost);
      window.clearTimeout(lostTimer);
      woken();
      canvas.removeEventListener('dragover', dragOver);
      canvas.removeEventListener('drop', dropped);
      canvas.removeEventListener('dblclick', doubled);
      themeWatch.disconnect();
      gestures.dispose();
      dial.dispose();
      stick?.dispose();
      offCube();
      handles.dispose();
      objects.dispose();
      joins.dispose();
      tools.dispose();
      model.dispose();
      ghost.dispose();
      ground.dispose();
      thumbs.dispose();
      real.dispose();
      scenes.dispose();
      guide.dispose();
      materials.dispose();
      renderer.dispose();
      for (const p of panes) { p.cover.remove(); p.cube.dispose(); if (p.rig !== rig) p.rig.stop(); }
      canvas.remove();
      gl.remove();
      boxEl.remove();
      host.classList.remove('fb-view-host');
    },
  };
}
