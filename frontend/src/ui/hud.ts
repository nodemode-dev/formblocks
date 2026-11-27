import { docStore } from './doc-store';
import { el, patchList, q, setClass, setHidden, setText, setTitle } from './dom';
import { icon } from './icons';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { S, fill } from './strings';

const T = S.hud;

interface Crumb { name: string; depth: number; last: boolean }

function hiddenCount(): number {
  const editing = docStore.editing();
  return docStore.placementsOf(editing).filter((p) => p.hidden).length;
}

onShellMounted(({ hosts }) => {
  const path = el(`<nav class="ui-hud-path" aria-label="${T.path}"></nav>`);
  const showAll = el<HTMLButtonElement>(`<button class="ui-btn ui-hud-show" type="button" hidden>${icon('eye')}<span class="ui-hud-show-text"></span></button>`);
  hosts.hud.append(path, showAll);
  const showText = q(showAll, '.ui-hud-show-text');

  path.addEventListener('click', (e) => {
    const crumb = (e.target as HTMLElement).closest<HTMLElement>('.ui-hud-crumb');
    if (!crumb || crumb.classList.contains('is-last')) return;
    const depth = Number(crumb.dataset.depth);
    const up = docStore.state.editing.length - 1 - depth;
    void (async () => { for (let i = 0; i < up; i++) if (!(await runCommand('submodel.leave'))) return; })();
  });
  showAll.addEventListener('click', () => { void runCommand('part.show'); });

  const paint = (): void => {
    const names = docStore.state.editing;
    const crumbs: Crumb[] = names.map((name, depth) => ({ name, depth, last: depth === names.length - 1 }));
    setHidden(path, crumbs.length < 2);
    patchList<Crumb>(path, crumbs, {
      key: (c) => `${c.depth}:${c.name}`,
      create: () => el('<button class="ui-hud-crumb" type="button"></button>'),
      update: (node, c) => {
        const sub = docStore.byName(c.name);
        setText(node, c.depth === 0 ? S.status.main : (sub?.title || c.name));
        node.dataset.depth = String(c.depth);
        setClass(node, 'is-last', c.last);
        setTitle(node, c.last ? T.here : T.back);
      },
    });
    const n = hiddenCount();
    setHidden(showAll, n === 0);
    setText(showText, fill(T.showAll, { n }));
    setTitle(showAll, T.showAllHint);
  };
  docStore.onChange(paint);
  paint();
});
