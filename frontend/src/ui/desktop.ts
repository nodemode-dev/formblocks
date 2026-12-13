import { commands } from './commands';
import { el } from './dom';
import { icon } from './icons';
import { NativeMenus, isMacDesktop } from './native-menu';
import { onShellMounted } from './shell';
import { S } from './strings';

const inDesktop = '__TAURI_INTERNALS__' in window;
const root = document.documentElement;
if (isMacDesktop()) root.classList.add('has-overlay-titlebar', 'has-native-menus');
else if (inDesktop) root.classList.add('has-caption-buttons');

const CAPTION = `<div class="ui-caption" role="group" aria-label="${S.native.window}">`
  + `<button class="ui-cap-btn" type="button" data-cap="min" title="${S.native.minimize}" aria-label="${S.native.minimize}">${icon('minimize')}</button>`
  + `<button class="ui-cap-btn" type="button" data-cap="max" title="${S.native.maximize}" aria-label="${S.native.maximize}"><span class="ui-cap-max">${icon('maximize')}</span><span class="ui-cap-restore">${icon('restore')}</span></button>`
  + `<button class="ui-cap-btn ui-cap-close" type="button" data-cap="close" title="${S.close}" aria-label="${S.close}">${icon('close')}</button></div>`;

async function captionButtons(end: HTMLElement): Promise<void> {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const win = getCurrentWindow();
  const box = el(CAPTION);
  end.append(box);
  const maxed = async (): Promise<void> => { root.classList.toggle('is-maximized', await win.isMaximized().catch(() => false)); };
  box.addEventListener('click', (e) => {
    const which = (e.target as HTMLElement).closest<HTMLElement>('[data-cap]')?.dataset.cap;
    if (which === 'min') void win.minimize();
    else if (which === 'max') void win.toggleMaximize().then(maxed);
    else if (which === 'close') void win.close();
  });
  void maxed();
  void win.onResized(() => { void maxed(); });
}

onShellMounted(({ hosts }) => {
  const gear = commands.get('prefs.open');
  const settingsBtn = el<HTMLButtonElement>(`<button class="ui-icon-btn ui-settings-btn" type="button" data-cmd="prefs.open">${icon('gear')}</button>`);
  const label = gear ? `${gear.title}` : S.native.settings;
  settingsBtn.title = label;
  settingsBtn.setAttribute('aria-label', label);
  hosts.end.append(settingsBtn);
  if (!inDesktop) return;
  for (const node of [hosts.topbar, hosts.topbar.querySelector<HTMLElement>('.ui-topbar-fill')]) node?.setAttribute('data-tauri-drag-region', '');
  if (isMacDesktop()) {
    const menus = new NativeMenus();
    void menus.build().catch(() => undefined);
  } else void captionButtons(hosts.end).catch(() => root.classList.remove('has-caption-buttons'));
});
