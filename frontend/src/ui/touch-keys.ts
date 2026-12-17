import { commands } from './commands';
import { onShellMounted } from './shell';
import { icon } from './icons';
import { S } from './strings';

/**
 * On a touch screen (a tablet, a phone, Android without a keyboard): a column of buttons over the 3D view for the keys
 * a builder presses most, so nothing waits on a keyboard. Each runs the same command its key does.
 */
const KEYS: Array<[id: string, ic: string, label: () => string]> = [
  ['edit.turn', 'rotate', () => S.edit.turn.title],
  ['edit.turnUp', 'rotate', () => S.touch.turnUp],
  ['edit.duplicate', 'duplicate', () => S.edit.duplicate.title],
  ['edit.delete', 'delete', () => S.edit.del.title],
  ['edit.escape', 'close', () => S.edit.escape.title],
];

const coarse = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

onShellMounted(({ hosts }) => {
  if (!coarse()) return;
  const bar = document.createElement('div');
  bar.className = 'fb-touchkeys';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', S.touch.bar);
  for (const [id, ic, label] of KEYS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fb-touchkey';
    b.dataset.cmd = id;
    b.title = label();
    b.setAttribute('aria-label', label());
    b.innerHTML = icon(ic);
    bar.append(b);
  }
  bar.addEventListener('pointerdown', (e) => e.stopPropagation());
  bar.addEventListener('click', (e) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]')?.dataset.cmd;
    if (id) commands.run(id);
  });
  hosts.viewport.append(bar);
});
