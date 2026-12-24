import { library } from '../io/library';
import { commands, keyLabel } from './commands';
import { whenExtras } from '../view/extras';
import { baseName, recentFiles, type Recent } from '../io/recent';
import { docStore } from './doc-store';
import { el, patchList, q, setHidden, setText, setTitle } from './dom';
import { icon } from './icons';
import { newModel, openModel } from './file-actions';
import { onPick } from './placing';
import { onShellMounted } from './shell';
import { S } from './strings';

const T = S.start;
const SHOWN = 5;
const CAN = ['edit.joinTool', 'build.panel', 'view.playBuild', 'file.manual'];

onShellMounted(({ hosts }) => {
  const card = el(`<section class="ui-card ui-start-card" role="region" aria-labelledby="ui-start-title" hidden>
<div class="ui-start-brand"><img class="ui-start-mark" src="/mark.png" width="24" height="24" alt="" decoding="sync">${S.app} <span translate="no">${T.by}</span></div>
<h2 class="ui-card-title" id="ui-start-title">${T.title}</h2>
<p class="ui-card-lead">${T.lead}</p>
<div class="ui-card-row"><button class="ui-btn ui-start-new" type="button">${icon('fileNew')}<span>${T.newModel}</span></button><button class="ui-btn ui-start-open" type="button">${icon('open')}<span>${T.open}</span></button></div>
<div class="ui-card-part ui-start-recent-box"><h3 class="ui-card-head">${T.recent}</h3><div class="ui-path-recent ui-start-recent"></div></div>
<div class="ui-card-part"><h3 class="ui-card-head">${T.can}</h3><div class="ui-start-can"></div></div>
</section>`);
  hosts.hud.append(card);
  const can = q(card, '.ui-start-can');
  for (const id of CAN) {
    const c = commands.get(id);
    if (!c) continue;
    const b = el<HTMLButtonElement>(`<button class="ui-start-can-row" type="button">${icon(c.icon ?? 'info')}<span class="ui-start-can-name"></span><kbd class="ui-start-can-key"></kbd></button>`);
    setText(q(b, '.ui-start-can-name'), T.canNames[id] ?? c.title);
    setText(q(b, '.ui-start-can-key'), keyLabel(c.keys));
    setTitle(b, c.summary);
    b.addEventListener('click', () => commands.run(id));
    can.append(b);
  }
  const recent = q(card, '.ui-start-recent');
  const recentBox = q(card, '.ui-start-recent-box');
  let holding = false;
  let dismissed = false;
  let previewing = false;
  let asked = -1;

  q(card, '.ui-start-new').addEventListener('click', () => {
    void newModel().then(() => {
      dismissed = true;
      paint();
      commands.run('parts.focus');
    });
  });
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
        setText(q(node, '.ui-path-name'), baseName(r.path));
        setText(q(node, '.ui-path-full'), r.path);
        setTitle(node, r.path);
        (node as HTMLButtonElement).disabled = !r.exists;
      },
    });
    setHidden(recentBox, list.length === 0);
  };

  const wanted = (): boolean => {
    const s = docStore.state;
    const empty = docStore.ready && docStore.placements.size === 0 && !s.path && !s.dirty && s.undo === null;
    if (docStore.placements.size > 0 || s.path) dismissed = false;
    return empty && library.usable && !holding && !dismissed && !previewing;
  };
  const paint = (): void => {
    const revision = docStore.state.revision;
    if (!wanted()) { setHidden(card, true); return; }
    if (asked === revision) { setHidden(card, false); return; }
    asked = revision;
    void recentFiles().then((list) => fillRecent(list.slice(0, SHOWN)), () => undefined).then(() => { if (wanted()) setHidden(card, false); });
  };
  onPick((part) => { holding = part !== null; paint(); });
  docStore.onChange(paint);
  library.onChange(paint);
  whenExtras((x) => x.player.onChange((s) => {
    if (previewing === (s.kind === 'preview')) return;
    previewing = s.kind === 'preview';
    paint();
  }));
  paint();
});
