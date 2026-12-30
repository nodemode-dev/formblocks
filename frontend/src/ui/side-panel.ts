import { api } from '../io/api';
import { library } from '../io/library';
import { settings } from '../io/settings';
import { buildBin } from './bin-store';
import { carry } from './carry';
import { commands } from './commands';
import { exportFavourites, importFavourites } from './favourites-file';
import { whenViewport } from './model-view';
import type { PaletteModule, PartsPalette } from './mounts';
import { noticeError } from './notice';
import { pick } from './placing';
import { onShellMounted } from './shell';
import { S } from './strings';
import { openWorkspace } from './workspaces';

const palettes = import.meta.glob<PaletteModule>('./palette/index.ts', { eager: true });

let parts: PartsPalette | null = null;

export const thumbnail = (part: string, colour: number, px: number): Promise<string> =>
  new Promise((resolve, reject) => whenViewport((v) => { v.thumbnail(part, colour, px).then(resolve, reject); }));

commands.add({
  id: 'parts.focus',
  title: S.cmd.searchParts.title,
  summary: S.cmd.searchParts.summary,
  icon: 'search',
  group: S.group.edit,
  keys: 'Mod+F',
  run: () => {
    openWorkspace('build');
    const panel = commands.get('panel.parts');
    if (panel?.checked && !panel.checked()) panel.run();
    parts?.focusSearch();
  },
});

onShellMounted(({ hosts }) => {
  const m = palettes['./palette/index.ts'];
  if (typeof m?.mountPartsPalette !== 'function') return;
  let p: PartsPalette;
  try {
    p = m.mountPartsPalette(hosts.panel, {
      get: (path) => api.get(path),
      put: (path, body) => api.put(path, body),
      thumbnail,
      build: buildBin,
      favourites: { exportFile: () => { void exportFavourites(); }, importFile: () => { void importFavourites(); } },
      onSettings: (fn) => { settings.onChange((s) => fn(s)); },
      onCarry: carry,
      onChoose: (part) => {
        pick(part);
        const typing = document.activeElement;
        if (typing instanceof HTMLInputElement && hosts.panel.contains(typing)) typing.blur();
      },
    });
  } catch (err) {
    noticeError(err);
    return;
  }
  parts = p;
  let found = library.usable;
  let ready = !!library.status?.index_ready;
  library.onChange((s) => {
    const nowFound = !!s?.found;
    const nowReady = !!s?.index_ready;
    if (nowFound !== found || nowReady !== ready) p.refresh();
    found = nowFound;
    ready = nowReady;
  });
  let recent = JSON.stringify(settings.value.recent_parts ?? null);
  settings.onChange((s) => {
    const now = JSON.stringify(s.recent_parts ?? null);
    if (now === recent) return;
    const first = recent === 'null';
    recent = now;
    if (!first) p.refresh();
  });
});
