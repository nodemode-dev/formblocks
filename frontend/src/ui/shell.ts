import { el, q } from './dom';
import { icon } from './icons';
import { S } from './strings';
import { W } from './workspace-strings';

const SPACES = [['build', 'wsBuild'], ['scene', 'wsScene'], ['animate', 'wsAnimate'], ['manual', 'wsManual']] as const;
const switcher = `<div class="ui-wsw" role="tablist" aria-label="${W.bar}">${SPACES.map(([id, glyph]) => `<button class="ui-wsw-btn" type="button" role="tab" data-ws="${id}" aria-label="${W.names[id]}">${icon(glyph)}<span class="ui-wsw-name">${W.names[id]}</span></button>`).join('')}</div>`;
const spaces = SPACES.slice(1).map(([id]) => [
  `<aside class="ui-ws-left" data-ws="${id}" tabindex="-1" aria-label="${W.part.left}" inert></aside>`,
  `<aside class="ui-ws-right" data-ws="${id}" tabindex="-1" aria-label="${W.part.right}" inert></aside>`,
  `<section class="ui-ws-bottom" data-ws="${id}" aria-label="${W.names[id]}" inert></section>`,
  `<section class="ui-ws-centre" data-ws="${id}" aria-label="${W.names[id]}" inert></section>`,
].join('')).join('');
const sideButton = (side: 'left' | 'right'): string => `<button class="ui-btn ui-ws-side-btn" type="button" data-side="${side}" aria-expanded="false"><span class="ui-ws-side-icon"></span><span class="ui-ws-side-name"></span></button>`;

const SHELL = `<div class="ui-app" data-workspace="build" data-ws-filled="" data-drawer="" data-tight="">
<header class="ui-topbar">
<div class="ui-topbar-start" data-tauri-drag-region>
<img class="ui-mark" src="/mark.png" width="24" height="24" alt="" decoding="sync">
<span class="ui-brand" data-tauri-drag-region>${S.app}</span>
<div class="ui-menu-wrap"><nav class="ui-menubar" role="menubar" aria-label="${S.menu}"></nav><div class="ui-menu" role="menu" aria-label="${S.menu}" hidden></div></div>
<span class="ui-docname"><span class="ui-docname-text">${S.untitled}</span><span class="ui-docname-dot" title="${S.unsaved}" aria-label="${S.unsaved}" hidden></span></span>
<div class="ui-file-tools" role="toolbar" aria-label="${S.region.fileTools}"></div>
</div>
${switcher}
<div class="ui-topbar-stop">
<span class="ui-topbar-fill"></span>
<div class="ui-topbar-tools" role="toolbar" aria-label="${S.region.editTools}"></div>
<div class="ui-topbar-end"></div>
</div>
</header>
<nav class="ui-doctabs" aria-label="${S.region.doctabs}"></nav>
<aside class="ui-panel ui-parts" aria-label="${W.part.left}"></aside>
<main class="ui-main" aria-label="${S.region.viewport}"><div class="ui-viewport"></div><p class="ui-no-webgl" role="status" hidden>${S.noWebgl}</p><div class="ui-hud"></div></main>
<aside class="ui-right" aria-label="${W.part.right}"></aside>
<nav class="ui-strip" aria-label="${S.region.strip}"></nav>
${spaces}
<div class="ui-ws-sides">${sideButton('left')}${sideButton('right')}</div>
<nav class="ui-ws-foot" aria-label="${W.bar}">${switcher}</nav>
<footer class="ui-status" aria-label="${S.region.status}"></footer>
<section class="ui-home" aria-label="${S.region.home}" hidden></section>
</div>`;

export interface ShellHosts {
  root: HTMLElement;
  topbar: HTMLElement;
  menubar: HTMLElement;
  menu: HTMLElement;
  end: HTMLElement;
  doctabs: HTMLElement;
  home: HTMLElement;
  docName: HTMLElement;
  fileTools: HTMLElement;
  tools: HTMLElement;
  panel: HTMLElement;
  main: HTMLElement;
  viewport: HTMLElement;
  hud: HTMLElement;
  left: HTMLElement;
  right: HTMLElement;
  colours: HTMLElement;
  tabPanes: Record<'model' | 'steps' | 'parts' | 'info', HTMLElement>;
  details: HTMLElement;
  summaries: { colours: HTMLElement; details: HTMLElement };
  strip: HTMLElement;
  status: HTMLElement;
}

export interface AppContext { hosts: ShellHosts }

let context: AppContext | null = null;
const mountHooks: Array<(ctx: AppContext) => void> = [];

export const appContext = (): AppContext | null => context;

export function onShellMounted(fn: (ctx: AppContext) => void): void {
  if (context) fn(context);
  else mountHooks.push(fn);
}

const box = (name: string): HTMLElement => el(`<div class="${name}"></div>`);

export function mountShell(appHost: HTMLElement): AppContext {
  if (appHost.childElementCount > 0) throw new Error('the shell is already mounted');
  appHost.innerHTML = SHELL;
  const root = q(appHost, '.ui-app');
  const hosts: ShellHosts = {
    root,
    topbar: q(root, '.ui-topbar'),
    menubar: q(root, '.ui-menubar'),
    menu: q(root, '.ui-menu'),
    end: q(root, '.ui-topbar-end'),
    doctabs: q(root, '.ui-doctabs'),
    home: q(root, '.ui-home'),
    docName: q(root, '.ui-docname'),
    fileTools: q(root, '.ui-file-tools'),
    tools: q(root, '.ui-topbar-tools'),
    panel: box('ui-parts-box'),
    main: q(root, '.ui-main'),
    viewport: q(root, '.ui-viewport'),
    hud: q(root, '.ui-hud'),
    left: q(root, '.ui-parts'),
    right: q(root, '.ui-right'),
    colours: box('ui-colours'),
    tabPanes: { model: box('ui-tabpanel'), steps: box('ui-tabpanel'), parts: box('ui-tabpanel'), info: box('ui-tabpanel') },
    details: box('ui-details'),
    summaries: { colours: el('<span class="ui-sec-sum"></span>'), details: el('<span class="ui-sec-sum"></span>') },
    strip: q(root, '.ui-strip'),
    status: q(root, '.ui-status'),
  };
  context = { hosts };
  return context;
}

export function runMountHooks(ctx: AppContext): void {
  for (const fn of mountHooks.splice(0)) fn(ctx);
}
