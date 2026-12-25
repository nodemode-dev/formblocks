import { askPart, partInfo } from '../io/lookup';
import { byFinger, coarse } from '../view/touch-hub';
import { commands, keyLabel } from './commands';
import { el, isMac, patchList, q, setAttr, setHidden, setHtml, setText } from './dom';
import { editTool, type EditTool } from './edit-keys';
import { icon } from './icons';
import { onNotice } from './notice';
import { holdNow, onPick, onPivotShown, onPointerPlace, type HoldNow } from './placing';
import { S, fill } from './strings';
import { UX } from './ux-strings';

const T = UX.hint;
const NEAR = 28;

interface Step { key: string; does: string }

const touching = (): boolean => byFinger() || coarse();
const keyOf = (id: string): string => keyLabel(commands.get(id)?.keys);

function stepsFor(h: HoldNow): Step[] {
  const finger = touching();
  const turns = finger ? [] : [{ key: keyOf('edit.turn'), does: T.turn }];
  if (h.kind === 'drag') return finger ? [{ key: T.letGo, does: T.putDown }] : [{ key: T.letGo, does: T.putDown }, ...turns, { key: isMac ? S.keyMod.mac : S.keyMod.other, does: T.free }, { key: S.keys.Escape ?? 'Esc', does: T.putBack }];
  return [{ key: finger ? T.tap : T.click, does: T.place }, ...turns, ...(finger ? [] : [{ key: keyOf('edit.tip'), does: T.tip }])];
}

const TOOLS: Partial<Record<EditTool, [string, string]>> = {
  brush: ['paint', S.edit.brushing],
  stamp: ['stamp', S.edit.stamping],
  sampler: ['pickColour', S.edit.sampling],
};

export function mountHint(room: HTMLElement): void {
  const node = el(`<div class="ui-hint" role="status" data-shown="false"><span class="ui-hint-icon"></span><span class="ui-hint-what"></span><span class="ui-hint-say"></span><span class="ui-hint-steps"></span><button class="ui-hint-stop" type="button"><kbd class="ui-key"></kbd><span>${T.stop}</span></button></div>`);
  const glyph = q(node, '.ui-hint-icon');
  const what = q(node, '.ui-hint-what');
  const say = q(node, '.ui-hint-say');
  const steps = q(node, '.ui-hint-steps');
  const stop = q<HTMLButtonElement>(node, '.ui-hint-stop');
  setText(q(stop, '.ui-key'), S.keys.Escape ?? 'Esc');
  stop.addEventListener('click', () => { commands.run('edit.escape'); });
  room.append(node);

  const nameOf = (h: HoldNow): string => {
    if (!h.part) return h.count === 1 ? S.place.one : fill(S.place.many, { n: h.count });
    const info = partInfo(h.part);
    if (info === undefined) void askPart(h.part).then(soon);
    return info?.description || h.part.replace(/\.dat$/i, '');
  };

  const paint = (): void => {
    const h = holdNow();
    const tool = h ? undefined : TOOLS[editTool()];
    setAttr(node, 'data-shown', String(!!h || !!tool));
    if (!h && !tool) { setAttr(node, 'data-aside', 'false'); return; }
    const mark = h ? (h.kind === 'part' ? 'brick' : h.kind === 'copies' ? 'duplicate' : 'move') : tool?.[0] ?? 'info';
    setHtml(glyph, icon(mark), mark);
    setText(what, h ? nameOf(h) : '');
    setHidden(what, !h);
    const words = !h ? tool?.[1] ?? '' : h.blocked ? T.blocked : !h.aimed && h.kind !== 'drag' && !touching() ? T.move : '';
    setAttr(node, 'data-tone', h?.blocked ? 'warn' : 'plain');
    setText(say, words);
    setHidden(say, !words);
    patchList<Step>(steps, h && !words ? stepsFor(h) : [], {
      key: (s) => s.does,
      create: () => el('<span class="ui-hint-step"><kbd class="ui-key"></kbd><span class="ui-hint-does"></span></span>'),
      update: (n, s) => { setText(q(n, '.ui-key'), s.key); setText(q(n, '.ui-hint-does'), s.does); },
    });
    setHidden(stop, h?.kind === 'drag' || (!!tool && !touching()));
  };

  let queued = false;
  const soon = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; paint(); });
  };
  onPick(soon);
  onPivotShown(soon);
  onPointerPlace(soon);
  onNotice(soon);
  commands.onKeys(soon);
  for (const type of ['pointerup', 'keyup'] as const) document.addEventListener(type, soon, true);
  document.addEventListener('pointermove', (e) => {
    if (node.dataset.shown !== 'true') return;
    const r = node.getBoundingClientRect();
    const over = e.clientX > r.left - NEAR && e.clientX < r.right + NEAR && e.clientY > r.top - NEAR && e.clientY < r.bottom + NEAR;
    setAttr(node, 'data-aside', String(over && !stop.matches(':hover')));
  }, { passive: true, capture: true });
  paint();
}
