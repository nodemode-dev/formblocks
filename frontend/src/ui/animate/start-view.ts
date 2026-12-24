import { AN } from '../anim-strings';
import { docStore } from '../doc-store';
import { el, q, setClass, setHidden, setText } from '../dom';
import { icon } from '../icons';
import { S } from '../strings';
import { openWorkspace } from '../workspaces';
import { typeIcon } from './names';
import { buildForMe, hasParts, onStudio, studio, usePreset } from './studio';
import { onStage, playFrom, previewing } from './stage';

const T = AN.start;
const FIRST = ['showcase', 'step-tour', 'build-and-back'];

/** The card over the 3D view when the model has no animation yet, or a new one is wanted. */
export function mountStart(centre: HTMLElement): { open(on: boolean): void } {
  let wanted = false;
  const node = el(`<section class="an-start" aria-label="${T.title}" hidden><button class="ui-icon-btn an-start-close" type="button" title="${S.close}" aria-label="${S.close}">${icon('close')}</button><h2>${T.title}</h2><p class="an-start-text"></p><button class="ui-btn ui-btn-primary an-start-build" type="button">${icon('playBuild')}<span>${T.build}</span></button><p class="ui-note an-start-note">${T.buildNote}</p><div class="an-start-cards">${FIRST.map((id) => `<button class="an-start-card" type="button" data-preset="${id}"><span class="an-chain"></span><b data-no-i18n></b><span class="an-start-about"></span></button>`).join('')}</div></section>`);
  const go = q<HTMLButtonElement>(node, '.an-start-build');
  go.addEventListener('click', () => {
    if (!hasParts()) { openWorkspace('build'); return; }
    wanted = false;
    void buildForMe().then(() => { paint(); playFrom(0); });
  });
  q(node, '.an-start-close').addEventListener('click', () => { wanted = false; paint(); });
  node.addEventListener('keydown', (e) => { if (e.key === 'Escape' && studio.anim) { e.preventDefault(); e.stopPropagation(); wanted = false; paint(); } });
  node.addEventListener('click', (e) => {
    const id = (e.target as Element).closest<HTMLElement>('[data-preset]')?.dataset.preset;
    if (!id) return;
    wanted = false;
    void usePreset(id).then((ok) => { paint(); if (ok) playFrom(0); });
  });
  const cards = Array.from(node.querySelectorAll<HTMLElement>('[data-preset]'));
  function paint(): void {
    const parts = hasParts();
    for (const c of cards) {
      const p = studio.presets.find((x) => x.id === c.dataset.preset);
      setText(q(c, 'b'), p?.name ?? '');
      setText(q(c, '.an-start-about'), p?.description ?? '');
      if (p && !q(c, '.an-chain').childElementCount) q(c, '.an-chain').innerHTML = p.animation.clips.map((x) => icon(typeIcon(x.type))).join('');
    }
    setText(q(node, '.an-start-text'), parts ? T.text : T.empty);
    setText(q(go, 'span:last-child'), parts ? T.build : T.toBuild);
    setHidden(q(node, '.an-start-cards'), !parts);
    setHidden(q(node, '.an-start-note'), !parts);
    setHidden(q(node, '.an-start-close'), !studio.anim);
    setHidden(node, previewing() || !(studio.loaded && docStore.ready && (wanted || !studio.anim) && (studio.presets.length > 0 || !parts)));
    setClass(node, 'is-empty', !parts);
  }
  onStudio((what) => { if (what !== 'pick') { if (what === 'anim' && studio.anim && !studio.anim.id) wanted = false; paint(); } });
  let covered = false;
  onStage(() => { if (previewing() !== covered) { covered = !covered; paint(); } });
  centre.append(node);
  paint();
  return { open: (on) => { wanted = on; paint(); if (on) go.focus({ preventScroll: true }); } };
}
