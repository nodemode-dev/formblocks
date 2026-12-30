import './build-panel.css';
import { api, ApiError } from '../io/api';
import { showDragGhosts, type DragGhost } from '../view/drag-hub';
import { commands } from './commands';
import { currentColour } from './current-colour';
import { docStore } from './doc-store';
import { el, q, setAttr, setClass, setHidden, setText } from './dom';
import { icon } from './icons';
import { heldPick } from './placing';
import { runCommand } from './run';
import { onShellMounted } from './shell';
import { S, fill } from './strings';
import { onWorkspace, openWorkspace, workspace } from './workspaces';

type Tab = 'array' | 'stack' | 'chain' | 'wall' | 'check';
type Mode = 'line' | 'grid' | 'ring';
interface Copy { part: string; colour: number; position: number[]; rotation: number[]; blocked: string | null }
interface Fit { copies: Copy[]; count: number; blocked: number; connector?: number; to_connector?: number }
interface Connections { joins: unknown[]; groups: string[][]; floating: string[] }

const B = S.build;
const STUD = 20;
const PLATE = 8;
const WAIT_MS = 140;
const TABS: Tab[] = ['array', 'stack', 'chain', 'wall', 'check'];

let open = false;
let tab: Tab = 'array';
let mode: Mode = 'line';
let token = 0;
let timer = 0;
let opener: ((t?: Tab) => void) | null = null;

export const buildOpen = (): boolean => open;

const selection = (): string[] => docStore.state.selection;

function field(root: HTMLElement, name: string): HTMLInputElement | HTMLSelectElement {
  return q<HTMLInputElement>(root, `[data-f="${name}"]`);
}

function num(root: HTMLElement, name: string, fallback: number): number {
  const v = Number(field(root, name).value);
  return Number.isFinite(v) ? v : fallback;
}

function plan(root: HTMLElement): { name: string; params: Record<string, unknown> } | null {
  const ids = selection();
  if (tab === 'array') {
    if (!ids.length) return null;
    if (mode === 'line') return { name: 'build.array', params: { ids, mode, count: num(root, 'count', 3), step: [num(root, 'dx', 4) * STUD, -num(root, 'dy', 0) * PLATE, num(root, 'dz', 0) * STUD] } };
    if (mode === 'grid') return { name: 'build.array', params: { ids, mode, columns: num(root, 'cols', 3), rows: num(root, 'rows', 2), step: [num(root, 'gx', 2) * STUD, 0, 0], step2: [0, 0, num(root, 'gz', 2) * STUD] } };
    return { name: 'build.array', params: { ids, mode, count: num(root, 'ring', 6), axis: field(root, 'axis').value, angle: num(root, 'angle', 360), radius: num(root, 'radius', 4) * STUD } };
  }
  if (tab === 'stack') {
    if (!ids.length) return null;
    return { name: 'build.stack', params: { ids, count: num(root, 'scount', 3), direction: field(root, 'dir').value } };
  }
  if (tab === 'chain') {
    if (ids.length !== 1) return null;
    const p: Record<string, unknown> = { part: ids[0], count: num(root, 'links', 4), way: num(root, 'way', 0), bend: num(root, 'bend', 0) };
    const pick = field(root, 'pair').value;
    if (pick) {
      const [a, b] = pick.split('>').map(Number);
      p['connector'] = a;
      p['to_connector'] = b;
    }
    return { name: 'build.chain', params: p };
  }
  if (tab === 'wall') {
    const part = field(root, 'brick').value.trim() || '3010.dat';
    return { name: 'build.wall', params: { part, colour: currentColour(), length: num(root, 'len', 12), courses: num(root, 'courses', 4), bond: field(root, 'bond').value, along: field(root, 'along').value, at: [num(root, 'ax', 0) * STUD, 0, num(root, 'az', 0) * STUD] } };
  }
  return null;
}

function reason(err: unknown): string {
  return err instanceof ApiError ? err.message : String(err);
}

onShellMounted(({ hosts }) => {
  const seg = (name: string, items: Array<[string, string]>): string => `<div class="ui-build-seg" role="radiogroup" data-seg="${name}">${items.map(([v, t]) => `<button type="button" role="radio" class="ui-build-opt" data-v="${v}">${t}</button>`).join('')}</div>`;
  const n = (f: string, label: string, value: number, min: number, max: number, step = 1): string => `<label class="ui-build-field"><span>${label}</span><input type="number" data-f="${f}" value="${value}" min="${min}" max="${max}" step="${step}"></label>`;
  const pick = (f: string, label: string, items: Array<[string, string]>): string => `<label class="ui-build-field"><span>${label}</span><select data-f="${f}">${items.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  const panel = el(`<section class="ui-build-panel" role="dialog" aria-label="${B.title}" hidden>
<header class="ui-build-head"><h3>${B.title}</h3><button type="button" class="ui-icon-btn ui-build-close" aria-label="${B.close}" title="${B.close}">${icon('close')}</button></header>
${seg('tab', TABS.map((t) => [t, B.tabs[t]]))}
<div class="ui-build-body" data-tab="array">
  ${seg('mode', [['line', B.modes.line], ['grid', B.modes.grid], ['ring', B.modes.ring]])}
  <div class="ui-build-grid" data-mode="line">${n('count', B.f.copies, 3, 1, 500)}${n('dx', B.f.dx, 4, -100, 100)}${n('dy', B.f.dy, 0, -100, 100)}${n('dz', B.f.dz, 0, -100, 100)}</div>
  <div class="ui-build-grid" data-mode="grid" hidden>${n('cols', B.f.cols, 3, 1, 100)}${n('rows', B.f.rows, 2, 1, 100)}${n('gx', B.f.gx, 2, -100, 100)}${n('gz', B.f.gz, 2, -100, 100)}</div>
  <div class="ui-build-grid" data-mode="ring" hidden>${n('ring', B.f.ring, 6, 2, 500)}${n('radius', B.f.radius, 4, 0, 200, 0.5)}${n('angle', B.f.angle, 360, 1, 360, 5)}${pick('axis', B.f.axis, [['y', 'Y'], ['x', 'X'], ['z', 'Z']])}</div>
</div>
<div class="ui-build-body" data-tab="stack" hidden><div class="ui-build-grid">${n('scount', B.f.copies, 3, 1, 500)}${pick('dir', B.f.dir, [['up', B.up], ['down', B.down]])}</div></div>
<div class="ui-build-body" data-tab="chain" hidden><div class="ui-build-grid">${n('links', B.f.links, 4, 1, 500)}${n('way', B.f.way, 0, 0, 23)}${n('bend', B.f.bend, 0, -180, 180, 5)}${pick('pair', B.f.pair, [['', B.auto]])}</div></div>
<div class="ui-build-body" data-tab="wall" hidden><div class="ui-build-grid"><label class="ui-build-field ui-build-wide"><span>${B.f.brick}</span><input type="text" data-f="brick" value="3010.dat" spellcheck="false"></label>${n('len', B.f.len, 12, 1, 200)}${n('courses', B.f.courses, 4, 1, 100)}${pick('bond', B.f.bond, [['running', B.running], ['stack', B.stacked]])}${pick('along', B.f.along, [['x', 'X'], ['z', 'Z']])}${n('ax', B.f.ax, 0, -200, 200)}${n('az', B.f.az, 0, -200, 200)}</div></div>
<div class="ui-build-body" data-tab="check" hidden><p class="ui-build-check"></p><div class="ui-build-actions"><button type="button" class="ui-btn" data-act="floating">${B.selectFloating}</button><button type="button" class="ui-btn" data-act="refresh">${B.refresh}</button></div></div>
<p class="ui-build-status" aria-live="polite"></p>
<footer class="ui-build-foot"><label class="ui-build-skip"><input type="checkbox" data-f="skip"> ${B.skip}</label><button type="button" class="ui-btn ui-btn-primary" data-act="apply">${B.apply}</button></footer>
</section>`);
  hosts.hud.append(panel);
  const status = q(panel, '.ui-build-status');
  const check = q(panel, '.ui-build-check');
  const apply = q<HTMLButtonElement>(panel, '[data-act="apply"]');
  const foot = q(panel, '.ui-build-foot');

  const paintSeg = (name: string, value: string): void => {
    for (const b of panel.querySelectorAll<HTMLElement>(`[data-seg="${name}"] .ui-build-opt`)) {
      const on = b.dataset.v === value;
      setClass(b, 'is-on', on);
      setAttr(b, 'aria-checked', String(on));
    }
  };
  const clear = (): void => { token++; showDragGhosts(null); };
  const say = (text: string, bad = false): void => { setText(status, text); setClass(status, 'is-bad', bad); };

  const pairs = async (): Promise<void> => {
    const select = field(panel, 'pair') as HTMLSelectElement;
    const ids = selection();
    const part = ids.length === 1 ? docStore.placements.get(ids[0] ?? '')?.part : undefined;
    if (!part) return;
    try {
      const got = (await api.run('build.chain_pairs', { part })).result as { pairs: Array<{ connector: number; to_connector: number; kinds: string[]; apart: number }> };
      const keep = select.value;
      const rows: Array<[string, string]> = [['', B.auto]];
      for (const p of got.pairs.slice(0, 60)) rows.push([`${p.connector}>${p.to_connector}`, fill(B.pairRow, { a: p.connector, ak: p.kinds[0] ?? '', b: p.to_connector, bk: p.kinds[1] ?? '' })]);
      const html = rows.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
      if (select.innerHTML !== html) select.innerHTML = html;
      if ([...select.options].some((o) => o.value === keep)) select.value = keep;
    } catch { /* the pair list stays on Automatic */ }
  };

  const preview = async (): Promise<void> => {
    if (!open) return;
    const mine = ++token;
    if (tab === 'check') {
      showDragGhosts(null);
      try {
        const got = (await api.run('model.connections', {})).result as Connections;
        if (mine !== token) return;
        setText(check, fill(B.checkText, { groups: got.groups.length, joins: got.joins.length, floating: got.floating.length }));
        say(got.floating.length ? B.floatingWarn : B.allHeld, got.floating.length > 0);
      } catch (err) { say(reason(err), true); }
      return;
    }
    const p = plan(panel);
    if (!p) {
      showDragGhosts(null);
      say(tab === 'chain' ? B.needOne : B.needSome);
      apply.disabled = true;
      return;
    }
    try {
      const got = (await api.run(`${p.name}_fit`, p.params)).result as Fit;
      if (mine !== token || !open) return;
      const ghosts: DragGhost[] = got.copies.map((c, i) => ({ id: `__build_${i}`, part: c.part, colour: c.colour, position: c.position, rotation: c.rotation, blocked: Boolean(c.blocked), marks: [] }));
      showDragGhosts(ghosts.length ? ghosts : null);
      say(got.blocked ? fill(B.someBlocked, { count: got.count, blocked: got.blocked }) : fill(B.ready, { count: got.count }), got.blocked > 0);
      apply.disabled = false;
    } catch (err) {
      if (mine !== token) return;
      showDragGhosts(null);
      say(reason(err), true);
      apply.disabled = true;
    }
  };
  const soon = (): void => { window.clearTimeout(timer); timer = window.setTimeout(() => { void preview(); }, WAIT_MS); };

  const show = (next: boolean, t?: Tab): void => {
    if (t) tab = t;
    open = next;
    setHidden(panel, !open);
    if (!open) { clear(); return; }
    document.dispatchEvent(new CustomEvent('fb-hud-panel', { detail: 'build' }));
    paintSeg('tab', tab);
    paintSeg('mode', mode);
    for (const body of panel.querySelectorAll<HTMLElement>('.ui-build-body')) setHidden(body, body.dataset.tab !== tab);
    setHidden(foot, tab === 'check');
    if (tab === 'chain') void pairs();
    if (tab === 'wall') {
      const held = heldPick();
      const brick = field(panel, 'brick') as HTMLInputElement;
      if (held && !brick.dataset.touched) brick.value = held.part;
    }
    soon();
  };
  opener = (t?: Tab) => {
    if (workspace() !== 'build') openWorkspace('build');
    show(t ? true : !open, t);
  };
  onWorkspace((id) => { if (open && id !== 'build') show(false); });
  document.addEventListener('fb-hud-panel', (e) => { if (open && (e as CustomEvent<string>).detail !== 'build') show(false); });

  panel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.ui-build-opt');
    const seg = b?.closest<HTMLElement>('[data-seg]')?.dataset.seg;
    if (b && seg === 'tab') show(true, b.dataset.v as Tab);
    if (b && seg === 'mode') {
      mode = b.dataset.v as Mode;
      paintSeg('mode', mode);
      for (const g of panel.querySelectorAll<HTMLElement>('[data-tab="array"] .ui-build-grid')) setHidden(g, g.dataset.mode !== mode);
      soon();
    }
    const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'apply') {
      const p = plan(panel);
      if (!p) return;
      const skip = (field(panel, 'skip') as HTMLInputElement).checked;
      clear();
      void runCommand(p.name, { ...p.params, skip_blocked: skip }).then(() => soon());
    }
    if (act === 'floating') void runCommand('select.floating').then(() => soon());
    if (act === 'refresh') soon();
    if ((e.target as HTMLElement).closest('.ui-build-close')) show(false);
  });
  panel.addEventListener('input', (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.f === 'brick') t.dataset.touched = '1';
    soon();
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); show(false); }
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') { e.preventDefault(); apply.click(); }
  });
  docStore.onChange(() => { if (open) { if (tab === 'chain') void pairs(); soon(); } });
});

commands.add(
  { id: 'build.panel', title: B.title, summary: B.summary, group: S.group.edit, icon: 'build', keys: 'Shift+B', run: () => opener?.() },
  { id: 'build.arrayTool', title: B.cmd.array, summary: B.cmdSummary.array, group: S.group.edit, icon: 'array', run: () => opener?.('array') },
  { id: 'build.stackTool', title: B.cmd.stack, summary: B.cmdSummary.stack, group: S.group.edit, icon: 'stack', run: () => opener?.('stack') },
  { id: 'build.chainTool', title: B.cmd.chain, summary: B.cmdSummary.chain, group: S.group.edit, icon: 'chain', run: () => opener?.('chain') },
  { id: 'build.wallTool', title: B.cmd.wall, summary: B.cmdSummary.wall, group: S.group.edit, icon: 'wall', run: () => opener?.('wall') },
  { id: 'build.checkTool', title: B.cmd.check, summary: B.cmdSummary.check, group: S.group.edit, icon: 'checkModel', run: () => opener?.('check') },
);
