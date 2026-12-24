import '../styles/selection-bar.css';
import { askPart, colourOf, onColours, partInfo } from '../io/lookup';
import { LOOK_EVENT } from './app-look';
import { openColours, closeColours } from './colour-pop';
import { commands, keyLabel } from './commands';
import { openSelectionMenu } from './context-menu';
import { docStore } from './doc-store';
import { el, q, setAttr, setClass, setHtml, setText, setTitle } from './dom';
import { hideToolOn, onHideTool } from './hide-tool';
import { icon } from './icons';
import { joining } from './join-tool';
import { onNotice } from './notice';
import { mountHint } from './place-hint';
import { holdNow, onPick, onPivotShown } from './placing';
import { onPlayOpen, playOpen } from './play-bar';
import { onShellMounted } from './shell';
import { S, fill, plural } from './strings';
import { UX } from './ux-strings';

const T = UX.bar;
const FITS = ['full', 'names', 'icons', 'few'];
const UNDER_CUBE = 420;

interface Act { id: string; name: string; glyph?: string; keyed?: boolean }

const GROUPS: Act[][] = [
  [
    { id: 'edit.turn', name: T.turn, keyed: true },
    { id: 'edit.tip', name: T.tip, keyed: true },
    { id: 'edit.nudgeUp', name: T.up, keyed: true },
    { id: 'edit.nudgeDown', name: T.down, keyed: true },
  ],
  [
    { id: 'edit.duplicate', name: T.duplicate, keyed: true },
    { id: 'edit.joinTool', name: T.join },
    { id: 'edit.hide', name: T.hide },
    { id: 'submodel.pack', name: T.group, glyph: 'group' },
    { id: 'edit.delete', name: T.del, keyed: true },
  ],
];

const face = (glyph: string, name: string): string => `<span class="ui-selbar-icon">${icon(glyph)}</span><span class="ui-selbar-name">${name}</span>`;

function button(a: Act): HTMLButtonElement {
  const c = commands.get(a.id);
  return el<HTMLButtonElement>(`<button class="ui-selbar-btn" type="button" data-cmd="${a.id}"${a.keyed ? ' data-keyed' : ''}>${face(a.glyph ?? c?.icon ?? 'info', a.name)}</button>`);
}

onShellMounted(({ hosts }) => {
  const room = el('<div class="ui-selbar-room"></div>');
  const bar = el(`<div class="ui-selbar" role="toolbar" aria-label="${T.label}" data-shown="false" inert><div class="ui-selbar-what"><span class="ui-selbar-title"></span><span class="ui-selbar-sub"></span></div></div>`);
  const title = q(bar, '.ui-selbar-title');
  const sub = q(bar, '.ui-selbar-sub');
  const colour = el<HTMLButtonElement>(`<button class="ui-selbar-btn" type="button" aria-haspopup="dialog" aria-expanded="false" title="${T.colourHint}"><span class="ui-selbar-icon"><span class="ui-selbar-chip"></span></span><span class="ui-selbar-name">${T.colour}</span></button>`);
  const chip = q(colour, '.ui-selbar-chip');
  const buttons = GROUPS.map((list) => list.map((a) => [a, button(a)] as const));
  const more = el<HTMLButtonElement>(`<button class="ui-selbar-btn" type="button" aria-haspopup="menu" aria-expanded="false" title="${T.moreHint}">${face('more', T.more)}</button>`);
  const line = (): HTMLElement => el('<span class="ui-selbar-line"></span>');
  bar.append(line(), colour);
  for (const list of buttons) bar.append(...list.map(([, b]) => b), line());
  bar.append(more);
  room.append(bar);
  hosts.hud.append(room);
  mountHint(room);

  const flat = buttons.flat();
  const find = (id: string): HTMLButtonElement => (flat.find(([a]) => a.id === id) as (typeof flat)[number])[1];
  const pack = find('submodel.pack');
  const join = find('edit.joinTool');
  colour.addEventListener('click', () => openColours(colour));
  more.addEventListener('click', () => openSelectionMenu(more));
  bar.addEventListener('pointerdown', (e) => e.stopPropagation());
  bar.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
    const list = Array.from(bar.querySelectorAll<HTMLButtonElement>('.ui-selbar-btn')).filter((b) => b.offsetParent !== null);
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    e.preventDefault();
    e.stopPropagation();
    list[(at + step + list.length) % list.length]?.focus();
  });

  const titles = (): void => {
    for (const [a, b] of flat) {
      const c = commands.get(b.dataset.cmd ?? a.id);
      setAttr(b, 'aria-label', c?.title ?? a.name);
      setTitle(b, [c?.title ?? a.name, keyLabel(c?.keys)].filter(Boolean).join(' · '));
    }
  };

  const what = (): [string, string] => {
    const ids = docStore.state.selection;
    const list = ids.map((id) => docStore.placements.get(id)).filter((p) => p !== undefined);
    const codes = new Set(list.map((p) => p.colour));
    const [code] = codes;
    const named = codes.size === 1 && code !== undefined ? colourOf(code)?.label ?? String(code) : fill(T.mixed, { n: codes.size });
    const one = list.length === 1 ? list[0] : undefined;
    if (!one) return [plural(list.length, S.status.part, S.status.parts), named];
    if (one.use) return [docStore.byName(one.part)?.title || one.part.replace(/\.ldr$/i, ''), S.tree.use];
    const info = partInfo(one.part);
    if (info === undefined) void askPart(one.part).then(paint);
    return [info?.description || one.part.replace(/\.dat$/i, ''), named];
  };

  const paint = (): void => {
    const ids = docStore.state.selection;
    const show = ids.length > 0 && !holdNow() && !hideToolOn() && !playOpen();
    if (!show && bar.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    if (!show) closeColours();
    setAttr(bar, 'data-shown', String(show));
    if (bar.inert === show) bar.inert = !show;
    if (!ids.length) return;
    const [name, more_] = what();
    setText(title, name);
    setTitle(title, name);
    setText(sub, more_);
    const codes = [...new Set(ids.map((id) => docStore.placements.get(id)?.colour))].slice(0, 4);
    const values = codes.map((c) => (c === undefined ? undefined : colourOf(c)?.value) ?? 'transparent');
    const slice = 100 / Math.max(1, values.length);
    const paintOf = values.length > 1 ? `linear-gradient(135deg, ${values.map((v, i) => `${v} ${i * slice}% ${(i + 1) * slice}%`).join(', ')})` : values[0] ?? '';
    if (chip.dataset.value !== paintOf) { chip.dataset.value = paintOf; chip.style.background = paintOf; }
    const use = ids.length === 1 && docStore.placements.get(ids[0] ?? '')?.use === true;
    const cmd = use ? 'submodel.unpack' : 'submodel.pack';
    if (pack.dataset.cmd !== cmd) {
      pack.dataset.cmd = cmd;
      setHtml(q(pack, '.ui-selbar-icon'), icon(use ? 'ungroup' : 'group'), use ? 'ungroup' : 'group');
      setText(q(pack, '.ui-selbar-name'), use ? T.ungroup : T.group);
      titles();
    }
    setClass(join, 'is-on', joining());
    setAttr(join, 'aria-pressed', String(joining()));
  };

  const fit = (): void => {
    const all = room.clientWidth;
    if (!all) return;
    const narrow = all <= UNDER_CUBE;
    const beside = all - (parseFloat(getComputedStyle(room).getPropertyValue('--beside')) || 0);
    const squeeze = (free: number): boolean => {
      let level = narrow ? 1 : 0;
      setAttr(room, 'data-fit', FITS[level] ?? '');
      while (level < FITS.length - 1 && bar.offsetWidth > free) setAttr(room, 'data-fit', FITS[++level] ?? '');
      return bar.offsetWidth <= free;
    };
    const under = !squeeze(beside) && narrow;
    if (under) squeeze(all);
    setAttr(room, 'data-under', String(under));
  };
  new ResizeObserver(fit).observe(room);
  document.addEventListener(LOOK_EVENT, () => requestAnimationFrame(fit));
  void document.fonts.ready.then(fit);
  new MutationObserver(fit).observe(hosts.viewport, { attributes: true, attributeFilter: ['data-touch-keys'] });

  let queued = false;
  const soon = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; paint(); });
  };
  docStore.onChange(soon);
  onColours(soon);
  onPick(soon);
  onPivotShown(soon);
  onHideTool(soon);
  onPlayOpen(soon);
  onNotice(soon);
  commands.onKeys(titles);
  titles();
  paint();
});
