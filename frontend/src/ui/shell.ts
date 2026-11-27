import { q } from './dom';
import { icon } from './icons';
import { S } from './strings';

const SHELL = `<div class="ui-app">
<header class="ui-topbar">
<div class="ui-menu-wrap"><button class="ui-icon-btn ui-menu-btn" type="button" title="${S.menu}" aria-label="${S.menu}" aria-haspopup="menu" aria-expanded="false">${icon('menu')}</button><div class="ui-menu" role="menu" aria-label="${S.menu}" hidden></div></div>
<img class="ui-mark" src="/mark.png" width="24" height="24" alt="" decoding="sync">
<span class="ui-brand">${S.app}</span>
<span class="ui-docname"><span class="ui-docname-text">${S.untitled}</span><span class="ui-docname-dot" title="${S.unsaved}" aria-label="${S.unsaved}" hidden></span></span>
<div class="ui-file-tools" role="toolbar" aria-label="${S.region.fileTools}"></div>
<span class="ui-topbar-fill"></span>
<div class="ui-topbar-tools" role="toolbar" aria-label="${S.region.editTools}"></div>
</header>
<aside class="ui-panel ui-parts" aria-label="${S.region.parts}"></aside>
<main class="ui-main" aria-label="${S.region.viewport}"><div class="ui-viewport"></div><div class="ui-hud"></div></main>
<aside class="ui-right" aria-label="${S.region.right}">
<section class="ui-colours" aria-label="${S.region.colours}"></section>
<section class="ui-tabs" aria-label="${S.region.tabs}"></section>
<section class="ui-details" aria-label="${S.region.details}"></section>
</aside>
<nav class="ui-strip" aria-label="${S.region.strip}"></nav>
<footer class="ui-status" aria-label="${S.region.status}"></footer>
</div>`;

export interface ShellHosts {
  root: HTMLElement;
  topbar: HTMLElement;
  menuButton: HTMLButtonElement;
  menu: HTMLElement;
  docName: HTMLElement;
  fileTools: HTMLElement;
  tools: HTMLElement;
  panel: HTMLElement;
  main: HTMLElement;
  viewport: HTMLElement;
  hud: HTMLElement;
  right: HTMLElement;
  colours: HTMLElement;
  tabs: HTMLElement;
  details: HTMLElement;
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

export function mountShell(appHost: HTMLElement): AppContext {
  if (appHost.childElementCount > 0) throw new Error('the shell is already mounted');
  appHost.innerHTML = SHELL;
  const root = q(appHost, '.ui-app');
  const hosts: ShellHosts = {
    root,
    topbar: q(root, '.ui-topbar'),
    menuButton: q<HTMLButtonElement>(root, '.ui-menu-btn'),
    menu: q(root, '.ui-menu'),
    docName: q(root, '.ui-docname'),
    fileTools: q(root, '.ui-file-tools'),
    tools: q(root, '.ui-topbar-tools'),
    panel: q(root, '.ui-parts'),
    main: q(root, '.ui-main'),
    viewport: q(root, '.ui-viewport'),
    hud: q(root, '.ui-hud'),
    right: q(root, '.ui-right'),
    colours: q(root, '.ui-colours'),
    tabs: q(root, '.ui-tabs'),
    details: q(root, '.ui-details'),
    strip: q(root, '.ui-strip'),
    status: q(root, '.ui-status'),
  };
  context = { hosts };
  return context;
}

export function runMountHooks(ctx: AppContext): void {
  for (const fn of mountHooks.splice(0)) fn(ctx);
}
