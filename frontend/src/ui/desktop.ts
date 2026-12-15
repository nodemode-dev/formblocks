import { commands } from './commands';
import { el, setClass } from './dom';
import { icon } from './icons';
import { NativeMenus, isMacDesktop } from './native-menu';
import { onShellMounted } from './shell';
import { S } from './strings';
import { A } from './suite-strings';

type Frame = 'own' | 'desktop' | 'mac' | 'none';
type Win = ReturnType<typeof import('@tauri-apps/api/window').getCurrentWindow>;

const inDesktop = '__TAURI_INTERNALS__' in window;
const root = document.documentElement;
const EDGES = ['North', 'South', 'East', 'West', 'NorthEast', 'NorthWest', 'SouthEast', 'SouthWest'] as const;
let frame: Frame = !inDesktop ? 'none' : isMacDesktop() ? 'mac' : (window as Window & { __FORMBLOCKS_TITLEBAR__?: string }).__FORMBLOCKS_TITLEBAR__ === 'desktop' ? 'desktop' : 'own';
let win: Promise<Win> | null = null;

const canChoose = (): boolean => inDesktop && /Linux/.test(navigator.platform) && !/Android/.test(navigator.userAgent);

async function use<T>(run: (w: Win) => Promise<T>): Promise<T | undefined> {
  try {
    win ??= import('@tauri-apps/api/window').then((m) => m.getCurrentWindow());
    return await run(await win);
  } catch {
    return undefined;
  }
}

const CAPTION = `<div class="ui-caption" role="group" aria-label="${S.native.window}">`
  + `<button class="ui-cap-btn" type="button" data-cap="min" title="${S.native.minimize}" aria-label="${S.native.minimize}">${icon('minimize')}</button>`
  + `<button class="ui-cap-btn" type="button" data-cap="max" title="${S.native.maximize}" aria-label="${S.native.maximize}"><span class="ui-cap-max">${icon('maximize')}</span><span class="ui-cap-restore">${icon('restore')}</span></button>`
  + `<button class="ui-cap-btn ui-cap-close" type="button" data-cap="close" title="${S.close}" aria-label="${S.close}">${icon('close')}</button></div>`;

async function maxed(): Promise<void> {
  setClass(root, 'is-maximized', !!(await use((w) => w.isMaximized())));
}

function captionButtons(end: HTMLElement): void {
  const box = el(CAPTION);
  end.append(box);
  box.addEventListener('click', (e) => {
    const which = (e.target as HTMLElement).closest<HTMLElement>('[data-cap]')?.dataset.cap;
    if (which === 'min') void use((w) => w.minimize());
    else if (which === 'max') void use((w) => w.toggleMaximize()).then(maxed);
    else if (which === 'close') void use((w) => w.close());
  });
  void maxed();
  void use((w) => w.onResized(() => { void maxed(); }));
}

function resizeEdges(): void {
  const box = el('<div class="ui-edges" aria-hidden="true"></div>');
  for (const edge of EDGES) {
    const grip = el(`<div class="ui-edge" data-edge="${edge}"></div>`);
    grip.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || frame !== 'own' || root.classList.contains('is-maximized')) return;
      e.preventDefault();
      void use((w) => w.startResizeDragging(edge));
    });
    box.append(grip);
  }
  document.body.append(box);
}

async function useDesktopTitlebar(on: boolean): Promise<void> {
  if (!canChoose() || (frame !== 'own' && frame !== 'desktop')) return;
  try {
    const core = await import('@tauri-apps/api/core');
    const got = await core.invoke<{ mode: Frame }>('titlebar_set', { desktop: on });
    if (got.mode === 'own' || got.mode === 'desktop') frame = got.mode;
  } catch {
    return;
  }
  setClass(root, 'has-desktop-titlebar', frame === 'desktop');
  setClass(root, 'has-caption-buttons', frame === 'own');
}

if (frame === 'own' || frame === 'desktop') {
  commands.add({
    id: 'view.desktopTitlebar',
    title: A.titlebar.title,
    summary: A.titlebar.summary,
    icon: 'layoutSingle',
    group: S.group.view,
    enabled: canChoose,
    checked: () => frame === 'desktop',
    run: () => { void useDesktopTitlebar(frame !== 'desktop'); },
  });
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
  if (frame === 'mac') {
    const menus = new NativeMenus();
    void menus.build().catch(() => undefined);
    return;
  }
  captionButtons(hosts.end);
  resizeEdges();
});
