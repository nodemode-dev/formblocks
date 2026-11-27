import { api } from '../io/api';
import { library } from '../io/library';
import { docStore } from './doc-store';
import { el, patchList, q, setHidden, setText, setTitle } from './dom';
import { icon } from './icons';
import { newModel, openModel } from './file-actions';
import { onPick } from './placing';
import { onShellMounted } from './shell';
import { S } from './strings';

const T = S.start;

interface Recent { path: string; exists: boolean }

function readRecent(raw: unknown): Recent[] {
  const files = (raw as { files?: unknown } | null)?.files;
  if (!Array.isArray(files)) return [];
  return files.flatMap((f): Recent[] => {
    if (typeof f === 'string') return [{ path: f, exists: true }];
    const o = f as { path?: unknown; exists?: unknown } | null;
    return typeof o?.path === 'string' ? [{ path: o.path, exists: o.exists !== false }] : [];
  }).slice(0, 5);
}

onShellMounted(({ hosts }) => {
  const card = el(`<section class="ui-card ui-start-card" role="region" aria-labelledby="ui-start-title" hidden>
<h2 class="ui-card-title" id="ui-start-title">${T.title}</h2>
<p class="ui-card-lead">${T.lead}</p>
<div class="ui-card-row"><button class="ui-btn ui-start-new" type="button">${icon('fileNew')}<span>${T.newModel}</span></button><button class="ui-btn ui-start-open" type="button">${icon('open')}<span>${T.open}</span></button></div>
<div class="ui-card-part ui-start-recent-box"><h3 class="ui-card-head">${T.recent}</h3><div class="ui-path-recent ui-start-recent"></div></div>
</section>`);
  hosts.hud.append(card);
  const recent = q(card, '.ui-start-recent');
  const recentBox = q(card, '.ui-start-recent-box');
  let holding = false;
  let asked = -1;

  q(card, '.ui-start-new').addEventListener('click', () => { void newModel(); });
  q(card, '.ui-start-open').addEventListener('click', () => { void openModel(); });
  recent.addEventListener('click', (e) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('.ui-path-row');
    if (row?.dataset.key) void openModel(row.dataset.key);
  });

  const fillRecent = (list: Recent[]): void => {
    patchList<Recent>(recent, list, {
      key: (r) => r.path,
      create: () => el('<button class="ui-path-row" type="button"><span class="ui-path-name"></span><span class="ui-path-full"></span></button>'),
      update: (node, r) => {
        setText(q(node, '.ui-path-name'), r.path.split(/[\\/]/).pop() ?? r.path);
        setText(q(node, '.ui-path-full'), r.path);
        setTitle(node, r.path);
        (node as HTMLButtonElement).disabled = !r.exists;
      },
    });
    setHidden(recentBox, list.length === 0);
  };

  const paint = (): void => {
    const s = docStore.state;
    const empty = docStore.ready && docStore.placements.size === 0 && !s.path && !s.dirty && s.undo === null;
    const show = empty && library.usable && !holding;
    setHidden(card, !show);
    if (show && asked !== s.revision) {
      asked = s.revision;
      void api.run('model.recent').then((a) => fillRecent(readRecent(a.result)), () => fillRecent([]));
    }
  };
  onPick((part) => { holding = part !== null; paint(); });
  docStore.onChange(paint);
  library.onChange(paint);
  paint();
});
