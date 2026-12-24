import { commands } from './commands';
import { el } from './dom';
import { icon } from './icons';
import { notice } from './notice';
import { openPlay } from './play-bar';
import { openRowMenu, rule, type RowAction } from './row-menu';
import { S } from './strings';
import { UX } from './ux-strings';
import { openWorkspace } from './workspaces';

const T = UX.top;
const GAP = 4;
const GROUPS = [
  ['file.picture', 'file.render', 'file.video'],
  ['file.manual', 'partslist.save'],
  ['file.export', 'file.sendFormShot', 'file.formshotSync'],
];

async function recordVideo(): Promise<void> {
  openWorkspace('build');
  await openPlay();
  document.querySelector<HTMLElement>('.ui-play-bar [data-a="record"]')?.focus();
  notice(T.videoNext);
}

commands.add({ id: 'file.video', title: T.video.title, summary: T.video.summary, icon: 'exportVideo', group: S.group.file, run: () => { void recordVideo(); } });

const items = (): RowAction[] => GROUPS.flatMap((group, i) => [
  ...(i ? [rule(`share${i}`)] : []),
  ...group.flatMap((id): RowAction[] => {
    const c = commands.get(id);
    return c ? [{ id: `share.${id}`, label: c.title, icon: c.icon, keys: c.keys, note: UX.share[id], hint: UX.share[id] ? undefined : c.summary, enabled: commands.enabled(c), run: () => { commands.run(id); } }] : [];
  }),
]);

export function shareButton(): HTMLButtonElement {
  const b = el<HTMLButtonElement>(`<button class="ui-btn ui-share-btn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="${T.share}" title="${T.shareHint}">${icon('share')}<span class="ui-top-name">${T.share}</span><span class="ui-share-more">${icon('chevronDown')}</span></button>`);
  b.addEventListener('click', () => {
    const r = b.getBoundingClientRect();
    openRowMenu(items(), { x: r.right, y: r.bottom + GAP, end: true }, b, T.share);
  });
  return b;
}
