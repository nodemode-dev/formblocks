import { whenExtras } from '../../view/extras';
import { pathEditor } from '../../view/path-edit';
import { el, q, setAttr, setClass, setDisabled, setHidden, setHtml, setText, setTitle } from '../dom';
import { icon } from '../icons';
import { CP } from '../path-strings';
import type { ShellHosts } from '../shell';
import { fill, S } from '../strings';
import { onWorkspace, workspace } from '../workspaces';
import { addPoint, onPaths, openPath, paths, record, setLooking, setPreview, toggleFly } from './store';

/** The few things done to a path all the time stand over the 3D view, so they are there while the panels are shut. */
export function mountBar(hosts: ShellHosts): void {
  const bar = el(`<div class="cp-bar" role="toolbar" aria-label="${CP.title}" hidden>
<span class="cp-bar-mark">${icon('cameraPath')}</span><span class="cp-bar-name" data-no-i18n></span><span class="cp-bar-say" role="status" hidden></span>
<button type="button" class="ui-btn ui-btn-primary" data-a="add">${icon('keyAdd')}<span>${CP.add.title}</span></button>
<button type="button" class="ui-btn ui-btn-primary" data-a="stop" hidden>${icon('stop')}<span>${CP.stop}</span></button>
<button type="button" class="ui-icon-btn" data-a="fly"></button>
<button type="button" class="ui-icon-btn" data-a="look" title="${CP.look.title}" aria-label="${CP.look.title}">${icon('lookThrough')}</button>
<button type="button" class="ui-icon-btn" data-a="whole" title="${CP.whole}" aria-label="${CP.whole}">${icon('fit')}</button>
<button type="button" class="ui-icon-btn" data-a="close" title="${CP.close}" aria-label="${CP.close}">${icon('close')}</button>
</div>`);
  const window = el(`<figure class="cp-window" aria-label="${CP.sees}" hidden><div class="cp-window-view"></div><figcaption><span>${CP.sees}</span><span class="cp-window-time"></span><button type="button" class="ui-icon-btn" title="${S.close}" aria-label="${S.close}">${icon('close')}</button></figcaption></figure>`);
  hosts.hud.append(bar, window);
  const part = (name: string): HTMLButtonElement => q<HTMLButtonElement>(bar, `[data-a="${name}"]`);
  const name = q(bar, '.cp-bar-name');
  const say = q(bar, '.cp-bar-say');
  const view = q(window, '.cp-window-view');
  const time = q(window, '.cp-window-time');
  setTitle(part('add'), CP.add.summary);
  part('add').addEventListener('click', addPoint);
  part('stop').addEventListener('click', () => { void record(); });
  part('fly').addEventListener('click', toggleFly);
  part('look').addEventListener('click', () => setLooking(!paths.looking));
  part('whole').addEventListener('click', () => pathEditor()?.overview());
  part('close').addEventListener('click', () => openPath(null));
  q(window, 'button').addEventListener('click', () => setPreview(false));

  let playing = false;
  const paint = (): void => {
    const here = workspace() === 'animate' && !playing;
    const { open, recording, flying, looking } = paths;
    const flies = (open?.keys.length ?? 0) > 1;
    setHidden(bar, !here || (!open && !recording));
    setAttr(hosts.root, 'data-path', open || recording ? 'open' : '');
    setText(name, open?.name ?? '');
    setHidden(name, recording);
    setText(say, recording ? fill(CP.recording, { n: Math.floor(paths.recorded) }) : CP.one);
    setHidden(say, !recording && flies);
    setClass(bar, 'is-recording', recording);
    setHidden(part('add'), recording);
    setHidden(part('stop'), !recording);
    for (const id of ['fly', 'look', 'whole', 'close']) setHidden(part(id), recording);
    const fly = part('fly');
    setHtml(fly, icon(flying ? 'pause' : 'play'), flying ? 'pause' : 'play');
    setTitle(fly, flying ? CP.pause : CP.preview);
    setAttr(fly, 'aria-label', flying ? CP.pause : CP.preview);
    setDisabled(fly, !flies);
    setDisabled(part('look'), !flies);
    setClass(part('look'), 'is-on', looking);
    setAttr(part('look'), 'aria-pressed', String(looking));
    const sees = here && open !== null && paths.preview && !looking && !recording && document.documentElement.dataset.form !== 'phone';
    if (window.hidden === sees) {
      setHidden(window, !sees);
      pathEditor()?.preview(sees ? view : null);
    }
  };
  onPaths((what) => {
    if (what === 'time') setText(time, fill('{t} s', { t: paths.seconds.toFixed(1) }));
    else paint();
  });
  onWorkspace(paint);
  whenExtras((x) => x.player.onChange((s) => {
    if (s.playing === playing) return;
    playing = s.playing;
    paint();
  }));
  paint();
}
