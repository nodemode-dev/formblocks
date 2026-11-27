import { api } from '../io/api';
import { settings } from '../io/settings';
import { colourOf, colourTable, onColours } from '../io/lookup';
import { currentColour, onCurrentColour, setCurrentColour } from './current-colour';
import { docStore } from './doc-store';
import { q, setText } from './dom';
import type { PaletteModule } from './mounts';
import { noticeError } from './notice';
import { runCommand } from './run';
import { onShellMounted } from './shell';

const palettes = import.meta.glob<PaletteModule>('./palette/index.ts', { eager: true });
const USED_PAUSE_MS = 300;

export function chooseColour(code: number): void {
  setCurrentColour(code);
  const ids = docStore.state.selection;
  if (!ids.length) return;
  if (ids.every((id) => docStore.placements.get(id)?.colour === code)) return;
  void runCommand('part.recolour', { ids, colour: code });
}

onShellMounted(({ hosts }) => {
  const sum = hosts.summaries.colours;
  sum.innerHTML = '<span class="ui-tree-swatch"></span><span class="ui-sec-sum-text"></span>';
  const swatch = q(sum, '.ui-tree-swatch');
  const name = q(sum, '.ui-sec-sum-text');
  const paintSum = (): void => {
    const code = currentColour();
    const c = colourOf(code);
    const value = c?.value ?? '';
    if (swatch.dataset.value !== value) { swatch.dataset.value = value; swatch.style.background = value; }
    setText(name, c ? `${c.label} · ${code}` : String(code));
  };
  paintSum();
  onCurrentColour(paintSum);
  onColours(paintSum);
  void colourTable().catch(() => undefined);
  const m = palettes['./palette/index.ts'];
  if (typeof m?.mountColourPalette !== 'function') return;
  try {
    const palette = m.mountColourPalette(hosts.colours, {
      get: (path) => api.get(path),
      onChoose: chooseColour,
      onStar: (code) => { void runCommand('colours.favourite', { colour: code }); },
    });
    palette.setCurrent(currentColour());
    onCurrentColour((code) => palette.setCurrent(code));
    settings.onChange((s) => { if (Array.isArray(s.favourite_colours)) palette.setFavourites(s.favourite_colours); });
    let asking = false;
    let again = false;
    let timer = 0;
    const askUsed = async (): Promise<void> => {
      if (asking) { again = true; return; }
      asking = true;
      try {
        do {
          again = false;
          const got = await api.run('colours.used');
          const rows = (got.result as { colours?: Array<{ code: number }> }).colours ?? [];
          palette.setUsed(rows.map((r) => r.code));
        } while (again);
      } catch { again = false; } finally { asking = false; }
    };
    docStore.onChange((change) => {
      if (!change.reset && !change.touched.size && !change.removed.size && !change.submodels) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { void askUsed(); }, USED_PAUSE_MS);
    });
    void askUsed();
  } catch (err) {
    noticeError(err);
  }
});
