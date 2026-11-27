import { api } from '../io/api';
import { currentColour, onCurrentColour, setCurrentColour } from './current-colour';
import { docStore } from './doc-store';
import type { PaletteModule } from './mounts';
import { noticeError } from './notice';
import { runCommand } from './run';
import { onShellMounted } from './shell';

const palettes = import.meta.glob<PaletteModule>('./palette/index.ts', { eager: true });

export function chooseColour(code: number): void {
  setCurrentColour(code);
  const ids = docStore.state.selection;
  if (!ids.length) return;
  if (ids.every((id) => docStore.placements.get(id)?.colour === code)) return;
  void runCommand('part.recolour', { ids, colour: code });
}

onShellMounted(({ hosts }) => {
  const m = palettes['./palette/index.ts'];
  if (typeof m?.mountColourPalette !== 'function') return;
  try {
    const palette = m.mountColourPalette(hosts.colours, { get: (path) => api.get(path), onChoose: chooseColour });
    palette.setCurrent(currentColour());
    onCurrentColour((code) => palette.setCurrent(code));
  } catch (err) {
    noticeError(err);
  }
});
