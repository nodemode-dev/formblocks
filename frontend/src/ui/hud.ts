import { onDial } from '../view/turn-hub';
import { docStore } from './doc-store';
import { el, patchList, q, setClass, setHidden, setText, setTitle } from './dom';
import { frozenItems, unfreeze } from './freeze';
import { icon } from './icons';
import { notice } from './notice';
import { onTurnAngle, pivotTool, typedAxisName, typeTurn } from './placing';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { S, fill } from './strings';
import { TL } from './tool-strings';
import { UX } from './ux-strings';

const T = S.hud;

interface Crumb { name: string; depth: number; last: boolean }

export function hiddenItems(): number {
  let n = 0;
  for (const sub of docStore.allSubmodels()) for (const p of docStore.placementsOf(sub)) if (p.hidden) n++;
  return n;
}

onShellMounted(({ hosts }) => {
  const path = el(`<nav class="ui-hud-path" aria-label="${T.path}"></nav>`);
  const showAll = el<HTMLButtonElement>(`<button class="ui-btn ui-hud-show" type="button" hidden>${icon('eye')}<span class="ui-hud-show-text"></span></button>`);
  const thawAll = el<HTMLButtonElement>(`<button class="ui-btn ui-hud-show ui-hud-frozen" type="button" title="${TL.freeze.all.summary}" hidden>${icon('snow')}<span class="ui-hud-show-text"></span></button>`);
  hosts.hud.append(path, showAll, thawAll);
  const showText = q(showAll, '.ui-hud-show-text');
  const thawText = q(thawAll, '.ui-hud-show-text');

  path.addEventListener('click', (e) => {
    const crumb = (e.target as HTMLElement).closest<HTMLElement>('.ui-hud-crumb');
    if (!crumb || crumb.classList.contains('is-last')) return;
    const depth = Number(crumb.dataset.depth);
    const up = docStore.state.editing.length - 1 - depth;
    void (async () => { for (let i = 0; i < up; i++) if (!(await runCommand('submodel.leave'))) return; })();
  });
  showAll.addEventListener('click', () => { void runCommand('part.show'); });
  thawAll.addEventListener('click', () => unfreeze());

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
    const n = hiddenItems();
    setHidden(showAll, n === 0);
    setText(showText, fill(T.showAll, { n }));
    setTitle(showAll, T.showAllHint);
    const cold = frozenItems();
    setHidden(thawAll, cold === 0);
    setText(thawText, fill(TL.freeze.count, { n: cold }));
  };
  docStore.onChange(paint);
  paint();

  const entry = el<HTMLInputElement>(`<input class="ui-hud-angle" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" maxlength="10" aria-label="${S.turn.typeLabel}" title="${S.turn.typeLabel}" data-shown="false">`);
  hosts.hud.append(entry);
  let shown = false;
  let typing = false;
  const rest = (): void => {
    if (typing) return;
    entry.value = `${UX.bar.turn} 0° ${typedAxisName()}`;
    entry.dataset.rest = 'yes';
  };
  onDial((spec) => {
    shown = spec !== null;
    entry.dataset.shown = String(shown);
    entry.tabIndex = shown ? 0 : -1;
    if (!shown && typing) { typing = false; entry.blur(); }
    rest();
  });
  onTurnAngle((degrees) => {
    if (typing) return;
    if (degrees === null) rest();
    else {
      entry.value = `${Math.round(degrees * 100) / 100}° ${typedAxisName()}`;
      entry.dataset.rest = 'no';
    }
  });
  entry.addEventListener('focus', () => {
    if (!shown) { entry.blur(); return; }
    typing = true;
    entry.value = `0° ${typedAxisName()}`;
    entry.select();
    notice(fill(S.turn.typeAngle, { axis: typedAxisName() }));
  });
  entry.addEventListener('blur', () => { typing = false; rest(); });
  entry.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); entry.blur(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const found = /^\s*(-?(?:\d+(?:[.,]\d*)?|[.,]\d+))\s*°?\s*[A-Za-z ]*$/.exec(entry.value);
    const degrees = found ? Number((found[1] ?? '').replace(',', '.')) : NaN;
    if (!Number.isFinite(degrees) || Math.abs(degrees) > 3600) { notice(S.turn.badAngle, 'error'); return; }
    entry.blur();
    void typeTurn(degrees);
  });
  window.addEventListener('keydown', (e) => {
    if (!shown || !pivotTool() || typing || e.ctrlKey || e.metaKey || e.altKey || !/^[0-9.-]$/.test(e.key)) return;
    const t = e.target;
    if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault();
    entry.dataset.rest = 'no';
    entry.focus();
    entry.value = e.key;
  }, true);
});
