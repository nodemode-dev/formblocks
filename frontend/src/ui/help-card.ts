import '../styles/guide.css';
import { commands, keyLabel } from './commands';
import { showPanel } from './dock-panels';
import { el, patchList, q, setAttr, setClass, setHidden, setHtml, setText, setTitle } from './dom';
import { GD } from './guide-strings';
import { icon } from './icons';
import { pointAt } from './point-at';
import { byTouch, fingerRows, keyRows, mouseRows, openKeys, paintRows } from './shortcuts';
import { onShellMounted } from './shell';
import { S } from './strings';
import { W } from './workspace-strings';
import { onWorkspace, openWorkspace, workspace, WORKSPACE_ICONS, type WorkspaceId } from './workspaces';

const T = GD.help;

/** What a row does: opens a panel, runs a command, presses a button that is there, and rings what to look at. */
interface Try { id: string; name: string; note: string; icon: string; panel?: string; run?: string; press?: string; point?: string }

const pane = (id: string): string => `[id="dp-pane-${id}"]`;
const LIBRARY = pane('animate.library');

const TRIES: Record<WorkspaceId, Try[]> = {
  build: [
    { id: 'part', name: T.build.part, note: T.build.partNote, icon: 'search', run: 'parts.focus', point: '.pp-root' },
    { id: 'join', name: T.build.join, note: T.build.joinNote, icon: 'join', run: 'edit.joinTool', point: '[data-tool="edit.joinTool"]' },
    { id: 'repeat', name: T.build.repeat, note: T.build.repeatNote, icon: 'array', run: 'build.panel' },
    { id: 'play', name: T.build.play, note: T.build.playNote, icon: 'playBuild', run: 'view.playBuild' },
  ],
  scene: [
    { id: 'setup', name: T.scene.setup, note: T.scene.setupNote, icon: 'lightRig', panel: 'scene.setups', point: pane('scene.setups') },
    { id: 'light', name: T.scene.light, note: T.scene.lightNote, icon: 'lightPoint', panel: 'scene.lights', point: '.ui-add-lights' },
    { id: 'camera', name: T.scene.camera, note: T.scene.cameraNote, icon: 'cameraAdd', run: 'scene.addCamera' },
    { id: 'picture', name: T.scene.picture, note: T.scene.pictureNote, icon: 'picture', run: 'file.picture' },
  ],
  animate: [
    { id: 'preset', name: T.animate.preset, note: T.animate.presetNote, icon: 'preset', panel: 'animate.library', press: `${LIBRARY} [data-value="presets"]`, point: LIBRARY },
    { id: 'add', name: T.animate.add, note: T.animate.addNote, icon: 'clip', panel: 'animate.library', press: `${LIBRARY} [data-value="types"]`, point: LIBRARY },
    { id: 'camera', name: T.animate.camera, note: T.animate.cameraNote, icon: 'cameraPath', point: '.an-tl [data-a="add-move"]' },
    { id: 'video', name: T.animate.video, note: T.animate.videoNote, icon: 'exportVideo', point: '.an-tl [data-a="video"]' },
  ],
  manual: [
    { id: 'style', name: T.manual.style, note: T.manual.styleNote, icon: 'palette', panel: 'manual.look', point: '.ui-mn-styles' },
    { id: 'move', name: T.manual.move, note: T.manual.moveNote, icon: 'move', point: '.ui-mn-paper' },
    { id: 'detail', name: T.manual.detail, note: T.manual.detailNote, icon: 'callout', point: '.ui-mn-bar-add' },
    { id: 'make', name: T.manual.make, note: T.manual.makeNote, icon: 'exportPdf', panel: 'manual.look', point: '.ui-mn-export' },
  ],
};

const KEYS: Record<WorkspaceId, string[]> = {
  build: ['edit.turn', 'edit.duplicate', 'edit.delete', 'edit.undo', 'view.fit', 'edit.escape'],
  scene: ['view.fit', 'view.displayPanel', 'file.picture', 'edit.undo'],
  animate: ['view.fit', 'edit.undo', 'edit.redo'],
  manual: ['edit.undo', 'edit.redo', 'file.save'],
};

const CARD = `<section class="ui-help" role="dialog" aria-modal="false" aria-labelledby="ui-help-title" tabindex="-1" hidden>
<div class="ui-help-head"><span class="ui-help-icon" aria-hidden="true"></span><h2 class="ui-help-title" id="ui-help-title"></h2><button class="ui-icon-btn ui-help-close" type="button" title="${S.close}" aria-label="${S.close}">${icon('close')}</button></div>
<div class="ui-help-scroll">
<p class="ui-help-lead"></p>
<button class="ui-help-find" type="button">${icon('search')}<span>${T.search}</span><kbd class="ui-kbd"></kbd></button>
<div class="ui-help-part"><h3 class="ui-help-name">${T.try}</h3><div class="ui-help-tries"></div></div>
<div class="ui-help-part"><h3 class="ui-help-name ui-help-keys-name"></h3><dl class="ui-keys-rows"></dl></div>
</div>
<div class="ui-help-foot"><button class="ui-btn ui-help-guide" type="button">${icon('guide')}<span>${T.guide}</span></button><button class="ui-btn ui-help-all" type="button">${icon('keyboard')}<span>${T.keys}</span></button></div>
</section>`;

let card: HTMLElement | null = null;
let button: HTMLButtonElement | null = null;

const there = (t: Try): boolean => (t.panel ? !!commands.get(`panel.${t.panel}`) : t.run ? !!commands.get(t.run) : !!t.point && !!document.querySelector(t.point));

function doTry(t: Try): void {
  closeHelp(false);
  if (t.panel) showPanel(t.panel);
  if (t.press) document.querySelector<HTMLElement>(t.press)?.click();
  if (t.run) commands.run(t.run);
  const at = t.point;
  if (!at) return;
  document.querySelector(at)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  pointAt(() => document.querySelector(at));
}

function paint(): void {
  if (!card) return;
  const ws = workspace();
  const words = T[ws];
  setHtml(q(card, '.ui-help-icon'), icon(WORKSPACE_ICONS[ws]), ws);
  setText(q(card, '.ui-help-title'), W.names[ws]);
  setText(q(card, '.ui-help-lead'), words.lead);
  const touch = byTouch();
  setText(q(card, '.ui-help-find kbd'), keyLabel(commands.get('palette.open')?.keys));
  setHidden(q(card, '.ui-help-find kbd'), touch);
  setText(q(card, '.ui-help-keys-name'), touch ? T.gestures : S.prefs.pages.keys ?? '');
  patchList(q(card, '.ui-help-tries'), TRIES[ws].filter(there), {
    key: (t) => `${ws}.${t.id}`,
    create: (t) => el(`<button class="ui-help-try" type="button"><span class="ui-help-try-icon">${icon(t.icon)}</span><span class="ui-help-try-words"><span class="ui-help-try-name">${t.name}</span><span class="ui-help-try-note">${t.note}</span></span>${icon('chevronRight')}</button>`),
    update: () => undefined,
  });
  paintRows(q(card, 'dl'), touch ? fingerRows() : [...(ws === 'manual' ? [] : mouseRows()), ...(ws === 'animate' ? [{ id: 'play', name: `${S.play.play}, ${S.play.pause.toLocaleLowerCase()}`, key: keyLabel('Space') }] : []), ...keyRows(KEYS[ws])]);
}

const helpOpen = (): boolean => !!card && !card.hidden;

export function openHelp(): void {
  if (!card) return;
  paint();
  const under = Math.round((button?.getBoundingClientRect().bottom ?? 0) + 6);
  card.style.setProperty('--help-top', `${under}px`);
  card.style.top = `${under}px`;
  setHidden(card, false);
  if (button) { setAttr(button, 'aria-expanded', 'true'); setClass(button, 'is-on', true); }
  card.focus({ preventScroll: true });
}

function closeHelp(refocus: boolean): void {
  if (!card || card.hidden) return;
  setHidden(card, true);
  if (button) { setAttr(button, 'aria-expanded', 'false'); setClass(button, 'is-on', false); }
  if (refocus) button?.focus({ preventScroll: true });
}

commands.add({ id: 'help.here', title: T.cmd.title, summary: T.cmd.summary, icon: 'help', group: S.group.help, keys: 'F1', run: () => { if (helpOpen()) closeHelp(true); else openHelp(); } });

onShellMounted(({ hosts }) => {
  card = el(CARD);
  (document.getElementById('overlay-root') ?? document.body).append(card);
  const own = card;
  button = el<HTMLButtonElement>(`<button class="ui-icon-btn ui-help-btn" type="button" data-cmd="help.here" aria-haspopup="dialog" aria-expanded="false" aria-label="${T.cmd.title}">${icon('help')}</button>`);
  const name = (): void => { if (button) setTitle(button, [T.cmd.title, keyLabel(commands.get('help.here')?.keys)].filter(Boolean).join(' · ')); };
  name();
  commands.onKeys(name);
  hosts.end.prepend(button);
  own.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('.ui-help-close')) { closeHelp(true); return; }
    if (t.closest('.ui-help-find')) { closeHelp(false); commands.run('palette.open'); return; }
    if (t.closest('.ui-help-guide')) { closeHelp(false); commands.run('help.guide'); return; }
    if (t.closest('.ui-help-all')) { closeHelp(false); openKeys(); return; }
    const row = t.closest<HTMLElement>('.ui-help-try')?.dataset.key;
    const found = TRIES[workspace()].find((x) => `${workspace()}.${x.id}` === row);
    if (found) { openWorkspace(workspace()); doTry(found); }
  });
  own.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    closeHelp(true);
  });
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Node;
    if (helpOpen() && !own.contains(t) && !button?.contains(t)) closeHelp(false);
  }, true);
  window.addEventListener('resize', () => closeHelp(false));
  onWorkspace(() => { if (helpOpen()) paint(); });
});
