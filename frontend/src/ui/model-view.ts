import { onShellMounted } from '../app';
import type { Placement } from '../io/api';
import { docStore } from './doc-store';
import { el, patchList, q, setHidden, setText } from './dom';

const VIEW = `<div class="ui-model-head"><h1 class="ui-model-title">Model</h1><span class="ui-model-count">0 parts</span></div>
<p class="ui-model-path"></p>
<div class="ui-model-scroll"><ol class="ui-model-list" aria-label="Parts of the submodel being edited"></ol><p class="ui-model-empty">No parts yet. Place parts from the command line, or ask an agent in the dock.</p></div>`;

const ROW = `<li class="ui-part-row"><span class="ui-part-id"></span><span class="ui-part-name"></span><span class="ui-part-colour"></span><span class="ui-part-where"></span></li>`;

function where(p: Placement): string {
  const [x, y, z] = p.position.map((v) => Number(v.toFixed(3)));
  return `${x}, ${y}, ${z} · step ${p.step ?? 1}${p.hidden ? ' · hidden' : ''}`;
}

onShellMounted(({ hosts }) => {
  const main = hosts.viewport;
  main.innerHTML = VIEW;
  const list = q<HTMLOListElement>(main, '.ui-model-list');
  const empty = q(main, '.ui-model-empty');
  const count = q(main, '.ui-model-count');
  const title = q(main, '.ui-model-title');
  const path = q(main, '.ui-model-path');

  docStore.onChange(({ touched }) => {
    const editing = docStore.editing();
    const placements = docStore.placementsOf(editing);
    const doc = docStore.state;
    patchList<Placement>(list, placements, {
      key: (p) => p.id,
      create: () => el(ROW),
      update: (node, p) => {
        if (!touched.has(p.id)) return;
        setText(q(node, '.ui-part-id'), p.id);
        setText(q(node, '.ui-part-name'), p.part);
        setText(q(node, '.ui-part-colour'), `colour ${p.colour}`);
        setText(q(node, '.ui-part-where'), where(p));
      },
    });
    const n = placements.length;
    setText(title, editing?.title || 'Model');
    setText(path, `${doc.path ?? 'Not saved yet'}${doc.dirty ? ' · unsaved changes' : ''}`);
    setText(count, n === 1 ? '1 part' : `${n} parts`);
    setHidden(empty, n > 0);
  });
});
