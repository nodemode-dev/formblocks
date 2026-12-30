import { keyHeaders } from '../../io/api';
import { PatinaWindow, type PatinaMaps } from '../../patina/patina-window';
import { surfacePort } from '../../view/surface-hub';
import { docStore } from '../doc-store';
import { t } from '../i18n';
import { MT } from '../material-strings';
import { notice } from '../notice';
import { setScene } from '../scene/store';
import { fill } from '../strings';
import { forgetLibrary } from './library';
import { putMaterial } from './put';

let win: PatinaWindow | null = null;

const idOf = (made: PatinaMaps): string => {
  const id = made.recipe ?? made.id;
  if (id.startsWith('draft/')) throw new Error(MT.saveFirst);
  return id;
};

/** Takes what FormMaterials drew just now: the list and the pictures on the parts are read again first. */
async function fresh(id: string): Promise<void> {
  forgetLibrary();
  surfacePort()?.forget(id);
  await surfacePort()?.load(id);
}

export function openMaker(): void {
  win ??= new PatinaWindow({
    overlay: () => document.getElementById('overlay-root') ?? document.body,
    request: (path, init) => fetch(path, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), ...keyHeaders() } }),
    toast: (text, kind) => notice(text, kind === 'error' ? 'error' : 'ok'),
    t,
    materials: [
      {
        id: 'parts', label: MT.putOn, before: async () => (docStore.state.selection.length ? '' : MT.pick),
        run: async (made) => {
          const id = idOf(made);
          await fresh(id);
          if (!(await putMaterial(id))) throw new Error(MT.pick);
          return fill(MT.put, { name: made.title });
        },
      },
      {
        id: 'floor', label: MT.layFloor,
        run: async (made) => {
          const id = idOf(made);
          await fresh(id);
          await setScene({ floor: id });
          return fill(MT.laid, { name: made.title });
        },
      },
    ],
    shapes: [],
  });
  void win.open('materials');
}
