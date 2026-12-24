import { catalogue, type CatalogueCommand } from '../../io/catalogue';
import { systemPlaces } from '../../io/dialog';
import { fuzzyScore } from '../command-palette';
import { commands, keyLabel, type WindowCommand } from '../commands';
import { invoke } from '../run';
import type { Button } from './store';

export interface Entry { run: string; title: string; meta: string; icon: string; why: string; keys: string; enabled: boolean; on?: boolean; reads?: boolean; go(): void }

const AREA_ICONS: Record<string, string> = {
  angle: 'angle', anim: 'timeline', bin: 'partsList', build: 'build', camera: 'camera', cameras: 'camera', clipboard: 'paste', colours: 'palette', floor: 'floor', formshot: 'sendShot',
  grid: 'grid', joint: 'jointLimits', keys: 'keyboard', library: 'folder', lights: 'lightPoint', manual: 'book', model: 'model3d', overlap: 'overlap', part: 'brick', parts: 'star', path: 'cameraPath',
  picture: 'picture', plan: 'rules', play: 'play', scene: 'wsScene', select: 'select', shadow: 'join', snap: 'snap', step: 'stepBreak', submodel: 'submodel', tabs: 'page', transform: 'axes',
  view: 'view', views: 'lookThrough', workspace: 'columns',
};

export const plain = (title: string): string => title.replace(/(\.\.\.|…)$/, '');

const fromWindow = (c: WindowCommand): Entry => ({
  run: `window:${c.id}`, title: plain(c.title), meta: c.group, icon: c.icon, why: c.summary, keys: keyLabel(c.keys),
  enabled: commands.enabled(c), on: c.checked?.(), go: () => { commands.run(c.id); },
});

const fromEngine = (c: CatalogueCommand): Entry => ({
  run: `engine:${c.name}`, title: plain(c.title), meta: c.name, icon: commands.all().find((w) => w.title === c.title)?.icon ?? AREA_ICONS[c.name.split('.')[0] ?? ''] ?? 'command',
  why: c.summary, keys: '', enabled: true, reads: c.readOnly, go: () => invoke(c),
});

export function entryOf(run: string): Entry | null {
  const at = run.indexOf(':');
  const id = run.slice(at + 1);
  if (run.startsWith('window:')) {
    const c = commands.get(id);
    return c ? fromWindow(c) : null;
  }
  const c = catalogue.find(id);
  return c ? fromEngine(c) : null;
}

export function buttonFor(run: string): Button {
  const e = run.startsWith('engine:') ? entryOf(run) : null;
  return e ? { run, name: e.title.slice(0, 40), icon: e.icon } : { run };
}

const needsPath = (c: CatalogueCommand): boolean => systemPlaces() && c.params.some((p) => p.required && (p.name === 'path' || p.name === 'folder'));

export function findEntries(query: string, most: number): Entry[] {
  const words = query.trim();
  const hits: Array<{ e: Entry; score: number }> = [];
  for (const c of commands.all()) {
    if (c.listed?.() === false) continue;
    const score = fuzzyScore(words, c.title) ?? fuzzyScore(words, `${c.title} ${c.group}`);
    if (score !== null) hits.push({ e: fromWindow(c), score: score + 1 });
  }
  const titles = new Set(hits.map((h) => h.e.title));
  if (words) for (const c of catalogue.all()) {
    if (c.readOnly || needsPath(c) || titles.has(plain(c.title))) continue;
    const score = Math.max(fuzzyScore(words, c.title) ?? -Infinity, fuzzyScore(words, c.name) ?? -Infinity);
    if (Number.isFinite(score)) hits.push({ e: fromEngine(c), score });
  }
  if (words) hits.sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title));
  return hits.slice(0, most).map((h) => h.e);
}
