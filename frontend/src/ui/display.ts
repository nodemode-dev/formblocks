import './display.css';
import { settings } from '../io/settings';
import { commands, keyLabel } from './commands';
import { el, q, setAttr, setClass, setHidden } from './dom';
import { icon } from './icons';
import { whenViewport } from './model-view';
import { DISPLAY } from '../view/doc-types';
import type { Display } from './mounts';
import { R } from './render-strings';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { S } from './strings';
import { APART, EDGE } from '../view/spot';
import { viewTools } from './view-tools';

const T = S.display;

export const FIRST: Display = { ...DISPLAY };

type Switch = 'grid' | 'axes' | 'smooth' | 'realistic';
const SWITCHES: Switch[] = ['grid', 'axes', 'smooth', 'realistic'];
const asSwitch = (v: string | undefined): Switch | null => (SWITCHES as string[]).includes(v ?? '') ? (v as Switch) : null;

type Choice = 'background' | 'style' | 'highlight' | 'lighting' | 'edges' | 'edge_width';

const CHOICES: Array<[Choice, string[]]> = [
  ['style', ['edges', 'shaded', 'flat', 'wireframe', 'xray']],
  ['edge_width', ['100', '200', '300', '450']],
  ['edges', ['part', 'black', 'grey', 'white']],
  ['background', ['theme', 'white', 'solid', 'gradient']],
  ['highlight', ['tint', 'outline', 'off']],
  ['lighting', ['studio', 'bright', 'dramatic']],
];

export function displayNow(): Display {
  const v = settings.value['display'];
  return v && typeof v === 'object' ? { ...FIRST, ...(v as Partial<Display>) } : { ...FIRST };
}

export function setDisplay(change: Partial<Display>): void {
  void runCommand('view.display', change as Record<string, unknown>).then(() => settings.refresh());
}

export function previewDisplay(change: Partial<Display>): void {
  whenViewport((v) => v.setDisplay({ ...displayNow(), ...change }));
}

const flip = (key: 'style', on: Display['style']): void => {
  setDisplay({ [key]: displayNow().style === on ? 'edges' : on });
};

let panelOpen: (() => void) | null = null;
let elsewhere: () => boolean = () => false;

/** Lets a workspace that holds these settings in a panel of its own show that instead; fn answers whether it did. */
export function setDisplayPlace(fn: () => boolean): void { elsewhere = fn; }

commands.add(
  { id: 'view.displayPanel', title: T.panel.title, summary: T.panel.summary, group: S.group.view, icon: 'shading', keys: 'D', run: () => { if (!elsewhere()) panelOpen?.(); } },
  { id: 'view.wireframe', title: T.wireframe.title, summary: T.wireframe.summary, group: S.group.view, icon: 'cube', keys: 'W', run: () => flip('style', 'wireframe') },
  { id: 'view.xray', title: T.xray.title, summary: T.xray.summary, group: S.group.view, icon: 'eye', keys: 'X', run: () => flip('style', 'xray') },
  { id: 'view.edges', title: T.edges.title, summary: T.edges.summary, group: S.group.view, icon: 'outline', keys: 'E', run: () => setDisplay({ style: displayNow().style === 'shaded' ? 'edges' : 'shaded' }) },
  { id: 'view.smooth', title: T.smooth.title, summary: T.smooth.summary, group: S.group.view, icon: 'render', run: () => setDisplay({ smooth: !displayNow().smooth }) },
);

settings.onChange(() => whenViewport((v) => v.setDisplay(displayNow())));

onShellMounted(({ hosts }) => {
  const button = el<HTMLButtonElement>(`<button class="ui-icon-btn ui-display-btn" type="button" aria-haspopup="dialog" aria-expanded="false">${icon('shading')}</button>`);
  button.title = `${T.panel.title} · ${keyLabel('D')}`;
  button.setAttribute('aria-label', T.panel.title);
  const rows = CHOICES.map(([key, values]) => `<div class="ui-display-row" data-key="${key}"><span class="ui-display-label">${T.labels[key]}</span><div class="ui-display-seg" role="radiogroup" aria-label="${T.labels[key]}">${values.map((v) => `<button type="button" role="radio" class="ui-display-opt" data-value="${v}">${T.lines[v] ?? T.values[v] ?? v}</button>`).join('')}</div></div>`).join('');
  const panel = el(`<section class="ui-display-panel" role="dialog" aria-label="${T.panel.title}" hidden>
<header class="ui-display-head"><h3 class="ui-display-title">${T.panel.title}</h3><button type="button" class="ui-icon-btn ui-display-close" aria-label="${S.close}" title="${S.close}">${icon('close')}</button></header>
${rows}
<div class="ui-display-row"><span class="ui-display-label">${T.labels.colour}</span><input class="ui-display-colour" type="color" aria-label="${T.labels.colour}"></div>
<div class="ui-display-row"><span class="ui-display-label">${T.labels.ground}</span><div class="ui-display-seg"><button type="button" role="switch" class="ui-display-opt" data-switch="grid">${T.values.grid}</button><button type="button" role="switch" class="ui-display-opt" data-switch="axes">${T.values.axes}</button></div></div>
<div class="ui-display-row"><span class="ui-display-label">${T.labels.surfaces}</span><div class="ui-display-seg"><button type="button" role="switch" class="ui-display-opt" data-switch="smooth" title="${T.smooth.summary}">${T.values.smooth}</button><button type="button" role="switch" class="ui-display-opt" data-switch="realistic" title="${R.realistic.summary}">${R.realistic.on}</button></div></div>
<div class="ui-display-foot"><button class="ui-btn ui-display-reset" type="button">${T.reset}</button><button class="ui-btn ui-display-more" type="button" data-cmd="prefs.space">${icon('gear')}${T.more}</button></div>
</section>`);
  const colour = q<HTMLInputElement>(panel, '.ui-display-colour');
  hosts.hud.append(panel);
  viewTools(hosts.hud).append(button);
  const paint = (): void => {
    const d = displayNow();
    for (const [key] of CHOICES) {
      for (const b of panel.querySelectorAll<HTMLElement>(`[data-key="${key}"] .ui-display-opt`)) {
        const on = b.dataset.value === String(d[key]);
        setClass(b, 'is-on', on);
        setAttr(b, 'aria-checked', String(on));
      }
    }
    for (const b of panel.querySelectorAll<HTMLElement>('[data-switch]')) {
      const on = d[asSwitch(b.dataset.switch) ?? 'grid'];
      setClass(b, 'is-on', on);
      setAttr(b, 'aria-checked', String(on));
    }
    if (colour.value !== d.colour) colour.value = d.colour;
  };
  const stand = (): void => {
    const room = hosts.hud.getBoundingClientRect();
    const seen = button.offsetWidth > 0;
    const b = seen ? button.getBoundingClientRect() : { left: room.right - EDGE, right: room.right - EDGE, top: room.bottom - EDGE, bottom: room.bottom - EDGE };
    const [w, h] = [panel.offsetWidth, panel.offsetHeight];
    const above = b.top - room.top - h - APART;
    const below = b.bottom - room.top + APART;
    const over = above >= EDGE ? above : below + h <= room.height - EDGE ? below : null;
    const left = b.left - room.left - w - APART;
    const x = over !== null ? b.right - room.left - w : left >= 0 ? left : b.right - room.left + APART;
    const within = (v: number, size: number, full: number): number => Math.round(Math.max(EDGE, Math.min(v, full - size - EDGE)));
    panel.style.left = `${within(x, w, room.width)}px`;
    panel.style.top = `${within(over ?? b.top - room.top, h, room.height)}px`;
  };
  new ResizeObserver(() => { if (!panel.hidden) stand(); }).observe(hosts.hud);
  const show = (open: boolean): void => {
    setHidden(panel, !open);
    setAttr(button, 'aria-expanded', String(open));
    setClass(button, 'is-on', open);
    if (open) {
      paint();
      stand();
      panel.querySelector<HTMLElement>('.ui-display-opt.is-on')?.focus();
    }
  };
  const closed = (): boolean => panel.hidden !== false;
  panelOpen = () => show(closed());
  button.addEventListener('click', () => { if (!closed() || !elsewhere()) show(closed()); });
  panel.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('.ui-display-more')) { show(false); return; }
    if ((e.target as HTMLElement).closest('.ui-display-close')) { show(false); button.focus(); return; }
    const b = (e.target as HTMLElement).closest<HTMLElement>('.ui-display-opt');
    const key = asSwitch(b?.dataset.switch);
    if (key) {
      setDisplay({ [key]: !displayNow()[key] });
    } else if (b?.dataset.value) {
      const key = b.closest<HTMLElement>('[data-key]')?.dataset.key as Choice | undefined;
      if (key) setDisplay({ [key]: key === 'edge_width' ? Number(b.dataset.value) : b.dataset.value } as Partial<Display>);
    }
  });
  colour.addEventListener('change', () => {
    const d = displayNow();
    setDisplay({ colour: colour.value, background: d.background === 'theme' || d.background === 'white' ? 'solid' : d.background });
  });
  q(panel, '.ui-display-reset').addEventListener('click', () => { void runCommand('view.display_reset').then(() => settings.refresh()); });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      show(false);
      button.focus();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!closed() && !panel.contains(e.target as Node) && !button.contains(e.target as Node)) show(false);
  });
  settings.onChange(paint);
  paint();
});
