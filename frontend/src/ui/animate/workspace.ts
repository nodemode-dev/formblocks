import '../../styles/animate.css';
import { live } from '../../io/live';
import type { PlayKind } from '../../view/play';
import { AN } from '../anim-strings';
import { isMac } from '../dom';
import { anyDialogOpen } from '../dialogs';
import { registerPanel, showPanel } from '../dock-panels';
import { onShellMounted } from '../shell';
import { onFirstShow, onWorkspace, openWorkspace, showSide, sidesAreDrawers, workspace } from '../workspaces';
import { XT } from '../extra-strings';
import { animateHosts } from './hosts';
import { mountMovement } from './movement';
import { mountInspector, type Inspector } from './inspector';
import { focusSearch, mountLibrary } from './library';
import { setLinkSpeed, setLoop } from './player-link';
import { playFrom, previewType, stopStage, toggle } from './stage';
import { addClip, choose, layout, newClip, onStudio, openSaved, refreshSources, startNew, startStudio, studio, usePreset } from './studio';
import { mountStart } from './start-view';
import { mountTimeline } from './timeline';
import { saveVideo } from './video';

let inspector: Inspector | null = null;
let start: ReturnType<typeof mountStart> | null = null;
let waitingType: string | null = null;

function add(type: string, at = -1): void {
  start?.open(false);
  const id = addClip(type, at);
  const slot = layout().clips.find((s) => s.id === id);
  playFrom(slot?.start ?? 0);
  if (sidesAreDrawers()) showSide('');
}
function change(type: string): void {
  if (inspector) inspector.changeType(type);
  else waitingType = type;
  showPanel('animate.settings');
}
function newOne(): void { start?.open(true); }

registerPanel({
  id: 'animate.library', title: AN.library.title, icon: 'clip', home: { workspace: 'animate', side: 'left', order: 10 }, least: 200, grows: true,
  mount: (host) => mountLibrary(host, {
    add, preview: (t) => { previewType(t); if (sidesAreDrawers()) showSide(''); }, change, fresh: () => change('copy:'),
    use: (id) => { start?.open(false); void usePreset(id).then((ok) => { if (ok) { if (sidesAreDrawers()) showSide(''); playFrom(0); } }); },
  }),
});
registerPanel({
  id: 'animate.settings', title: AN.whole.panel, icon: 'gear', home: { workspace: 'animate', side: 'right', order: 10, group: 'animate' }, least: 200, grows: true,
  mount: (host) => {
    inspector = mountInspector(host, { opened: () => undefined });
    if (waitingType !== null) { inspector.changeType(waitingType); waitingType = null; }
  },
});
registerPanel({
  id: 'animate.paths', title: AN.whole.paths, icon: 'cameraPath', home: { workspace: 'animate', side: 'right', order: 20, group: 'animate' }, least: 200, grows: true,
  mount: (host) => {
    const scroll = document.createElement('div');
    scroll.className = 'ui-pp-scroll';
    scroll.append(animateHosts().paths);
    host.append(scroll);
  },
});

registerPanel({ id: 'animate.movement', title: XT.move.title, icon: 'keyframe', home: { workspace: 'animate', side: 'right', order: 15, group: 'animate' }, least: 200, grows: true, mount: mountMovement });

onFirstShow('animate', ({ bottom, centre }) => {
  startStudio();
  mountTimeline(bottom, {
    movement: () => { start?.open(false); showPanel('animate.movement'); },
    library: () => { showPanel('animate.library'); if (!sidesAreDrawers()) focusSearch(); },
    newOne, video: saveVideo,
    rename: () => { showPanel('animate.settings'); inspector?.rename(); },
  });
  start = mountStart(centre);
});
onWorkspace((id) => { if (id === 'animate') refreshSources(); });

onStudio((what) => {
  if (what === 'pick' && studio.pick.what !== 'none' && !sidesAreDrawers()) showPanel('animate.settings');
});

/** Space plays and pauses anywhere in Animate but in a field or on a button. */
onShellMounted(() => document.addEventListener('keydown', (e) => {
  if (workspace() !== 'animate' || e.key !== ' ' || e.repeat || e.altKey || e.shiftKey || (isMac ? e.metaKey : e.ctrlKey) || anyDialogOpen()) return;
  const at = e.target instanceof Element ? e.target : null;
  if (at?.closest('input, select, textarea, button, [contenteditable], .ui-menu')) return;
  e.preventDefault();
  e.stopPropagation();
  toggle();
}, true));

/** Opens a saved animation in Animate and plays it. */
export function showAnimation(id: string, more: { speed?: unknown; loop?: unknown } = {}): void {
  openWorkspace('animate');
  start?.open(false);
  void openSaved(id).then((found) => {
    if (!found) return;
    if (typeof more.speed === 'number') setLinkSpeed(more.speed);
    playFrom(0);
    if (typeof more.loop === 'boolean') setLoop(more.loop);
  });
}

live.on('play', (m) => {
  if (workspace() !== 'animate') return;
  if (m.action === 'stop') stopStage();
  const id = (m.sequence as { animation?: { id?: string } } | undefined)?.animation?.id;
  if (m.action === 'start' && m.kind === 'animation' && id) showAnimation(id, m);
});

export const animating = (): boolean => workspace() === 'animate';
export const togglePlay = toggle;

/** Opens Animate with a new animation of one ready-made type, as the simple play bar has it. */
export async function animateKind(kind: PlayKind, more: { loop?: boolean; length?: number | null } = {}): Promise<void> {
  openWorkspace('animate');
  await startNew([newClip(kind, { length: more.length ?? null })], [], undefined, more.loop === true);
  start?.open(false);
  choose({ what: 'clip', id: 'c1' });
  playFrom(0);
}
