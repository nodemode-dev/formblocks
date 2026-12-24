import { settings } from '../io/settings';
import { coarse, onCoarse } from '../view/touch-hub';
import { onDial } from '../view/turn-hub';
import { docStore } from './doc-store';
import { q, setAttr } from './dom';
import { icon } from './icons';
import { dragging, holding, onPick } from './placing';
import { onPlayOpen, playOpen } from './play-bar';
import { onShellMounted } from './shell';
import { S } from './strings';
import { stickShown } from './touch-look';
import { TK } from './touch-strings';

type Needs = 'part' | 'selection' | 'nothing';
interface Key { id: string; at: string; icon: string; needs: Needs; label: () => string }

const TURN: Key[] = [
  { id: 'edit.turnUp', at: 'up', icon: 'tipAway', needs: 'part', label: () => S.turn.up.title },
  { id: 'edit.turnLeft', at: 'left', icon: 'turnLeft', needs: 'part', label: () => S.turn.left.title },
  { id: 'edit.turnRight', at: 'right', icon: 'turnRight', needs: 'part', label: () => S.turn.right.title },
  { id: 'edit.turnDown', at: 'down', icon: 'tipTowards', needs: 'part', label: () => S.turn.down.title },
];

const MOVE: Key[] = [
  { id: 'edit.nudgeUp', at: 'up', icon: 'nudgeUp', needs: 'selection', label: () => S.edit.up.title },
  { id: 'edit.nudgeDown', at: 'down', icon: 'nudgeDown', needs: 'selection', label: () => S.edit.down.title },
  { id: 'edit.duplicateInPlace', at: 'copy', icon: 'duplicate', needs: 'selection', label: () => S.edit.duplicateInPlace.title },
  { id: 'edit.delete', at: 'delete', icon: 'delete', needs: 'selection', label: () => S.edit.del.title },
  { id: 'edit.escape', at: 'back', icon: 'close', needs: 'nothing', label: () => S.edit.escape.title },
];

const PLAY_GAP = 8;

const choice = (name: string, first: string): string => String(settings.value[name] ?? first);

function works(needs: Needs): boolean {
  if (needs === 'nothing') return true;
  if (docStore.state.selection.length > 0) return true;
  return needs === 'part' && (holding() || dragging());
}

onShellMounted(({ hosts }) => {
  const host = hosts.viewport;
  const buttons: Array<[HTMLButtonElement, Needs]> = [];
  const group = (name: string, label: string, keys: Key[]): void => {
    const bar = document.createElement('div');
    bar.className = 'fb-touchkeys';
    bar.dataset.group = name;
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', label);
    for (const k of keys) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fb-touchkey';
      b.dataset.cmd = k.id;
      b.dataset.at = k.at;
      b.title = k.label();
      b.setAttribute('aria-label', k.label());
      b.innerHTML = icon(k.icon);
      buttons.push([b, k.needs]);
      bar.append(b);
    }
    bar.addEventListener('pointerdown', (e) => e.stopPropagation());
    bar.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[aria-disabled="true"]')) e.stopPropagation();
    });
    host.append(bar);
  };
  group('move', TK.moveKeys, MOVE);
  group('turn', TK.turnKeys, TURN);

  let queued = false;
  const paint = (): void => {
    queued = false;
    for (const [b, needs] of buttons) setAttr(b, 'aria-disabled', String(!works(needs)));
  };
  const soon = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(paint);
  };
  const look = (): void => {
    const keys = choice('touch_keys', 'auto');
    setAttr(host, 'data-touch-keys', settings.ready && (keys === 'on' || (keys === 'auto' && coarse())) ? 'on' : 'off');
    setAttr(host, 'data-touch-side', choice('touch_side', 'right'));
    setAttr(host, 'data-touch-size', choice('touch_size', 'medium'));
    setAttr(host, 'data-stick', stickShown() ? 'on' : 'off');
  };

  let lift = '';
  const raise = (): void => {
    const bar = playOpen() ? hosts.hud.querySelector<HTMLElement>('.ui-play-bar') : null;
    const under = host.getBoundingClientRect();
    const over = bar?.getBoundingClientRect();
    const low = over && over.height > 0 && over.top > under.top + under.height / 2;
    const next = low ? `${Math.ceil(under.bottom - over.top + PLAY_GAP)}px` : '';
    if (next === lift) return;
    lift = next;
    if (next) host.style.setProperty('--play-lift', next);
    else host.style.removeProperty('--play-lift');
  };
  const watch = new ResizeObserver(raise);
  watch.observe(host);
  let watched = false;
  const played = (): void => {
    if (!watched && playOpen()) { watched = true; watch.observe(q(hosts.hud, '.ui-play-bar')); }
    setAttr(host, 'data-play', playOpen() ? 'open' : 'closed');
    raise();
  };

  docStore.onChange(soon);
  onPick(soon);
  onDial(soon);
  host.addEventListener('pointerup', soon);
  settings.onChange(look);
  onCoarse(look);
  onPlayOpen(played);
  look();
  paint();
  played();
});
