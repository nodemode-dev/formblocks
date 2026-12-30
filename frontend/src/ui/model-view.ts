import { onShellMounted } from './shell';
import { api, type Ray } from '../io/api';
import { library } from '../io/library';
import { colourTable, onColours } from '../io/lookup';
import { docStore } from './doc-store';
import { setText, store, stored } from './dom';
import { LV } from './live-strings';
import { environmentSource, materialSource } from './material-source';
import type { Ghost, Layout, PointerPhase, ViewModule, Viewport, ViewName } from './mounts';
import { noticeError } from './notice';
import { runCommand } from './run';
import { S } from './strings';
import { tapMode } from './tap-mode';

const views = import.meta.glob<ViewModule>('../view/index.ts', { eager: true });

const LAYOUT_KEY = 'formblocks.layout';
export const LAYOUTS: Layout[] = ['single', 'quad', 'horizontal', 'vertical'];
const keptLayout = (): Layout => LAYOUTS.find((l) => l === stored(LAYOUT_KEY)) ?? 'single';

let view: Viewport | null = null;
const ready = new Set<(v: Viewport) => void>();
const pointer = new Set<(ray: Ray, phase: PointerPhase) => boolean>();
const hover = new Set<(id: string | null) => void>();

export const viewport = (): Viewport | null => view;

export function whenViewport(fn: (v: Viewport) => void): void {
  if (view) fn(view);
  else ready.add(fn);
}

export function onViewportPointer(fn: (ray: Ray, phase: PointerPhase) => boolean): void { pointer.add(fn); }

export function onViewportHover(fn: (id: string | null) => void): void { hover.add(fn); }

export function showGhost(g: Ghost | null): void { view?.setGhost(g); }

export function thumbnail(part: string, colour: number, px: number): Promise<string> {
  return view ? view.thumbnail(part, colour, px) : Promise.reject(new Error('no viewport'));
}

export function setView(name: ViewName): void { view?.setView(name); }

export function fitView(): void { view?.fit(); }

export function refreshShapes(): void { view?.refreshShapes(); }

let picking = false;

export function setPicking(on: boolean): void { picking = on; }

let lastPick: string | null = null;

function pick(ids: string[], mode: 'set' | 'add' | 'toggle'): void {
  if (picking) return;
  const tap = mode === 'set' && ids.length ? tapMode() : 'set';
  if (tap !== 'set') {
    const change = ids.filter((id) => docStore.isSelected(id) === (tap === 'remove'));
    if (change.length) void runCommand(tap === 'add' ? 'select.add' : 'select.remove', { ids: change });
    return;
  }
  lastPick = mode === 'set' && ids.length === 1 ? ids[0] ?? null : null;
  if (!ids.length) {
    if (mode === 'set' && docStore.state.selection.length) void runCommand('select.clear');
    return;
  }
  if (mode === 'set') {
    const now = docStore.state.selection;
    if (now.length !== ids.length || ids.some((id) => !docStore.isSelected(id))) void runCommand('select.set', { ids });
    return;
  }
  const off = ids.filter((id) => docStore.isSelected(id));
  const on = ids.filter((id) => !docStore.isSelected(id));
  if (on.length) void runCommand('select.add', { ids: on });
  else if (off.length && mode === 'toggle') void runCommand('select.remove', { ids: off });
}

const stepShown = (): number | null => {
  const s = docStore.state;
  return s.step < s.steps ? s.step : null;
};

function feed(v: Viewport): void {
  const snap = docStore.snapshot();
  if (!snap) return;
  v.setDoc(snap);
  v.setSelection(snap.selection);
  v.setStep(stepShown());
}

const AGAIN_KEY = 'formblocks-view-again';
const AGAIN_MS = 60000;

/** The 3D view's graphics are gone for good: loads the page again from the engine, which holds the model, at most once a minute. */
async function startAgain(host: HTMLElement): Promise<void> {
  try {
    await api.doc();
    const last = Number(sessionStorage.getItem(AGAIN_KEY)) || 0;
    if (Math.abs(Date.now() - last) > AGAIN_MS) {
      sessionStorage.setItem(AGAIN_KEY, String(Date.now()));
      location.reload();
      return;
    }
  } catch (err) {
    noticeError(err);
  }
  const none = host.parentElement?.querySelector<HTMLElement>('.ui-no-webgl');
  if (!none) return;
  setText(none, LV.viewLost);
  none.hidden = false;
  host.querySelector('canvas')?.addEventListener('webglcontextrestored', () => { none.hidden = true; }, { once: true });
}

onShellMounted(({ hosts }) => {
  const m = views['../view/index.ts'];
  if (typeof m?.createViewport !== 'function') return;
  const host = hosts.viewport;
  try {
    view = m.createViewport(host, {
      fetchMesh: (part) => api.mesh(part),
      surfaces: materialSource,
      environment: environmentSource,
      colours: () => colourTable().then((t) => t.colours),
      onPick: pick,
      onHover: (id) => { for (const fn of hover) fn(id); },
      onPointer: (ray, phase) => { for (const fn of pointer) if (fn(ray, phase)) return; },
      onLost: () => { void startAgain(host); },
      layout: keptLayout(),
      cube: S.cube,
    });
    view.onLayout((l) => store(LAYOUT_KEY, l));
  } catch (err) {
    const none = host.parentElement?.querySelector<HTMLElement>('.ui-no-webgl');
    if (none) none.hidden = false;
    noticeError(err);
    return;
  }
  const v = view;
  host.addEventListener('dblclick', (e) => {
    const p = lastPick && !picking && e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey ? docStore.placements.get(lastPick) : undefined;
    if (p?.use) void runCommand('submodel.enter', { id: p.id });
  });
  if (docStore.ready) feed(v);
  for (const fn of ready) fn(v);
  ready.clear();
  new ResizeObserver(() => v.resize()).observe(host);
  onColours(() => v.refreshColours());
  const libraryKey = (s = library.status): string | null => (s ? (s.found ? `${s.folder}|${s.update}` : '') : null);
  let shapesFrom = libraryKey();
  library.onChange((s) => {
    const key = libraryKey(s);
    if (key && shapesFrom !== null && key !== shapesFrom) v.refreshShapes();
    if (key !== null) shapesFrom = key;
  });

  docStore.onChange((c) => {
    const v = view;
    if (!v) return;
    if (c.reset && c.snapshot) v.setDoc(c.snapshot);
    else if (c.changes) v.applyChanges(c.changes);
    const before = c.before;
    const s = docStore.state;
    if (c.reset || !before || before.selection.join() !== s.selection.join()) v.setSelection(s.selection);
    if (c.reset || !before || before.step !== s.step || before.steps !== s.steps) v.setStep(stepShown());
    if (v.alone() && (c.reset || !before || before.editing.join() !== s.editing.join())) v.setAlone(false);
  });
});
