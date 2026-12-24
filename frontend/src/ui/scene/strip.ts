import { settings } from '../../io/settings';
import { viewExtras } from '../../view/extras';
import { SHAPES } from '../../view/frame-guide';
import type { SceneCamera } from '../../view/scene-types';
import { commands } from '../commands';
import { docStore } from '../doc-store';
import { el, escapeHtml, patchList, q, setAttr, setClass, setText, setTitle } from '../dom';
import { icon } from '../icons';
import { SC } from '../scene-strings';
import { onWorkspace, workspace } from '../workspaces';
import { newCamera } from './lists';
import { endLook, lookingThrough, lookThrough, onLooking, poseOf } from './look-through';
import { choose, chosenThing, onSceneUi, scene } from './store';

const T = SC.cameras;
const PIC_H = 132;
const WAIT_MS = 700;
const REST = 8;

/** Small pictures through every camera, drawn one at a time when the window has nothing else to do. */
export function mountStrip(host: HTMLElement): void {
  const node = el(`<div class="ui-cams"><div class="ui-cams-row"><button class="ui-cam ui-cam-new" type="button" title="${escapeHtml(T.add)}"><span class="ui-cam-pic">${icon('cameraAdd')}</span><span class="ui-cam-name">${escapeHtml(T.addShort)}</span></button><div class="ui-cams-list" role="group" aria-label="${escapeHtml(T.strip)}"></div></div><div class="ui-cams-acts"></div></div>`);
  const list = q(node, '.ui-cams-list');
  q(node, '.ui-cam-new').addEventListener('click', newCamera);
  for (const id of ['file.picture', 'file.render']) {
    const c = commands.get(id);
    if (!c) continue;
    const b = el<HTMLButtonElement>(`<button class="ui-btn" type="button" data-cmd="${id}">${icon(c.icon)}<span>${escapeHtml(c.title.replace(/\.+$/, ''))}</span></button>`);
    b.title = c.summary;
    b.addEventListener('click', () => { const t = chosenThing(); if (t?.what === 'camera') lookThrough(t.name); });
    q(node, '.ui-cams-acts').append(b);
  }
  host.append(node);

  const drawn = new Map<string, string>();
  const urls = new Map<string, string>();
  const near = new Set<string>();
  let turn = 0;
  let timer = 0;
  let busy = false;
  let rest = 0;

  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const name = (e.target as HTMLElement).dataset.key ?? '';
      if (e.isIntersecting) near.add(name);
      else near.delete(name);
    }
    ask();
  }, { root: q(node, '.ui-cams-row') });

  const wants = (c: SceneCamera): string => `${turn}|${c.scene.position.join()}|${c.scene.target.join()}|${c.scene.up.join()}|${c.fov}|${c.projection}|${c.aspect}`;

  const draw = async (): Promise<void> => {
    timer = 0;
    const x = viewExtras();
    if (busy || !x || workspace() !== 'scene' || document.visibilityState !== 'visible' || !docStore.ready) return;
    const next = scene().cameras.find((c) => near.has(c.name) && drawn.get(c.name) !== wants(c));
    if (!next) return;
    if (x.player.status().playing) { ask(); return; }
    busy = true;
    const began = performance.now();
    const what = wants(next);
    try {
      const size = x.size();
      const ratio = SHAPES[next.aspect] ?? Math.max(0.6, Math.min(2, size.width / Math.max(1, size.height)));
      const width = Math.round(Math.min(PIC_H * ratio, PIC_H * 1.8));
      const blob = await x.picture({ width, height: Math.round(width / ratio), background: 'scene', ground: true, step: 'shown', view: 'current', pose: poseOf(next) });
      const card = list.querySelector<HTMLElement>(`[data-key="${CSS.escape(next.name)}"]`);
      drawn.set(next.name, what);
      if (card) {
        const url = URL.createObjectURL(blob);
        const img = q<HTMLImageElement>(card, 'img');
        const old = urls.get(next.name);
        urls.set(next.name, url);
        img.src = url;
        await img.decode().catch(() => undefined);
        setClass(card, 'is-drawn', true);
        if (old) URL.revokeObjectURL(old);
      }
    } catch {
      drawn.set(next.name, what);
    } finally {
      busy = false;
      rest = (performance.now() - began) * REST;
      ask();
    }
  };
  const ask = (): void => {
    if (timer || busy) return;
    timer = window.setTimeout(() => { void draw(); }, Math.max(40, Math.min(rest, 4000)));
  };
  const stale = (): void => {
    turn++;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { void draw(); }, WAIT_MS);
  };

  list.addEventListener('click', (e) => {
    const name = (e.target as Element).closest<HTMLElement>('.ui-cam')?.dataset.key;
    if (!name) return;
    const again = lookingThrough() === name;
    choose({ what: 'camera', name });
    if (again) endLook();
    else lookThrough(name);
  });

  const paint = (): void => {
    const on = chosenThing();
    const through = lookingThrough();
    patchList<SceneCamera>(list, scene().cameras, {
      key: (c) => c.name,
      create: () => {
        const card = el(`<button class="ui-cam" type="button"><span class="ui-cam-pic">${icon('camera')}<img alt="" decoding="async"></span><span class="ui-cam-name" data-no-i18n></span></button>`);
        requestAnimationFrame(() => { if (card.isConnected) seen.observe(card); });
        return card;
      },
      update: (card, c) => {
        setText(q(card, '.ui-cam-name'), c.name);
        setTitle(card, T.go);
        setClass(card, 'is-on', on?.what === 'camera' && on.name === c.name);
        setClass(card, 'is-through', through === c.name);
        setAttr(card, 'aria-pressed', String(through === c.name));
      },
    });
    const names = new Set(scene().cameras.map((c) => c.name));
    for (const [name, url] of urls) {
      if (names.has(name)) continue;
      URL.revokeObjectURL(url);
      urls.delete(name);
      drawn.delete(name);
      near.delete(name);
    }
    ask();
  };
  let lit = '';
  onSceneUi(() => {
    paint();
    const { lights, settings: set } = scene();
    const now = JSON.stringify([lights, set]);
    if (now !== lit) { lit = now; stale(); }
  });
  onLooking(paint);
  docStore.onChange((c) => { if (c.reset || c.touched.size || c.removed.size || c.before?.step !== docStore.state.step) stale(); });
  settings.onChange(stale);
  onWorkspace((id) => { if (id === 'scene') ask(); });
}
