import { commands } from '../commands';
import { Dialog } from '../dialogs';
import { el, patchList, q, setAttr, setClass, setHtml, setText, setTitle } from '../dom';
import { icon } from '../icons';
import { segmented, toggleField } from '../panel-parts';
import { settleRoving } from '../roving';
import { S, fill } from '../strings';
import { builtTools, firstRail, isBuilt, railFace, railNow, setRail } from '../tool-rail';
import { W } from '../workspace-strings';
import { buttonFor } from './entries';
import { pickFrom } from './pick';
import { sortable } from './sortable';
import { DIVIDER, onMine, RAIL_MOST, type Button, type Rail } from './store';
import { MP } from './strings';

const T = MP.rail;
interface Row { key: string; b: Button }

class RailDialog extends Dialog {
  private readonly on = el(`<div class="mp-rail-list" data-list="on" role="listbox" aria-label="${T.on}"></div>`);
  private readonly off = el(`<div class="mp-rail-list" data-list="off" role="listbox" aria-label="${T.off}"></div>`);
  private readonly say = el('<span class="ui-pp-say" role="status"></span>');
  private readonly side = segmented<Rail['side']>({ label: T.side, value: 'left', options: [{ value: 'left', label: T.left, icon: 'panelLeft' }, { value: 'right', label: T.right, icon: 'panelRight' }], onChange: (side) => setRail({ ...railNow(), side }) });
  private readonly names = toggleField({ label: T.names, value: true, onChange: (names) => setRail({ ...railNow(), names }) });
  private readonly line: HTMLButtonElement;

  constructor() {
    super(T.cmd.title.replace(/\.+$/, ''), 'mp-rail');
    const column = (title: string, list: HTMLElement): HTMLElement => {
      const n = el('<section class="mp-rail-col"><h3 class="mp-title"></h3></section>');
      setText(q(n, 'h3'), title);
      n.append(list);
      return n;
    };
    const button = (label: string, glyph: string, run: () => void): HTMLButtonElement => {
      const b = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${icon(glyph)}<span></span></button>`);
      setText(q(b, 'span:last-child'), label);
      b.addEventListener('click', run);
      return b;
    };
    this.line = button(T.addLine, 'layoutHorizontal', () => this.addLine());
    const acts = el('<div class="mp-rail-acts"></div>');
    acts.append(button(T.addCommand, 'add', () => this.addCommand()), this.line);
    const all = el(`<p class="ui-note mp-rail-all">${T.all}</p>`);
    const look = el(`<div class="mp-rail-look"><span class="mp-rail-label">${T.side}</span><span class="mp-rail-label">${T.names}</span></div>`);
    q(look, 'span:first-child').after(this.side.node);
    look.append(this.names.node);
    const cols = el('<div class="mp-rail-cols"></div>');
    cols.append(column(T.on, this.on), column(T.off, this.off));
    this.off.after(all);
    this.body.append(el(`<p class="ui-note mp-rail-hint">${T.hint}</p>`), cols, acts, look, this.say);
    const first = el<HTMLButtonElement>(`<button class="ui-btn mp-rail-first" type="button">${T.first}</button>`);
    first.addEventListener('click', () => setRail({ ...firstRail(), side: railNow().side, names: railNow().names }));
    const done = el<HTMLButtonElement>(`<button class="ui-btn ui-btn-primary" type="button">${MP.panel.done}</button>`);
    done.addEventListener('click', () => this.close());
    this.foot.append(first, done);
    for (const list of [this.on, this.off]) this.bind(list);
    sortable(cols, { lists: () => [this.on, this.off], item: '.mp-rail-row', active: () => true, accepts: (list, item) => list === this.on || !!item.dataset.built, onDrop: () => this.fromRows() });
    onMine((changed) => { if (this.isOpen && changed.has('tool_rail')) this.paint(); });
  }

  show(): void {
    this.scrim.parentElement?.append(this.scrim);
    this.paint();
    this.open(this.on.querySelector<HTMLElement>('.mp-rail-row') ?? undefined);
  }

  private bind(list: HTMLElement): void {
    list.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('.mp-rail-row');
      if (row && (e.target as HTMLElement).closest('.mp-rail-move')) this.across(row);
    });
    list.addEventListener('keydown', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('.mp-rail-row');
      if (!row) return;
      const rows = Array.from(list.children) as HTMLElement[];
      const at = rows.indexOf(row);
      const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (by && e.altKey) {
        const to = rows[at + by];
        if (list !== this.on || !to) return;
        list.insertBefore(row, by > 0 ? to.nextSibling : to);
        row.focus();
        this.fromRows();
        setText(this.say, fill(W.part.moved, { name: row.getAttribute('aria-label') ?? '', n: at + by + 1, of: rows.length }));
      } else if (by) {
        const next = rows[at + by];
        if (next) { settleRoving(rows, next); next.focus(); }
      } else if (e.key === 'Enter' || e.key === ' ' || (e.key === 'Delete' && list === this.on)) this.across(row);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
  }

  private across(row: HTMLElement): void {
    const list = row.parentElement as HTMLElement;
    const near = (row.nextElementSibling ?? row.previousElementSibling) as HTMLElement | null;
    if (list === this.off) this.on.append(row);
    else if (row.dataset.built) this.off.append(row);
    else row.remove();
    this.fromRows();
    (near ?? this.on.querySelector<HTMLElement>('.mp-rail-row'))?.focus();
  }

  private fromRows(): void {
    const now = railNow();
    const runs = (list: HTMLElement): string[] => Array.from(list.children, (n) => (n as HTMLElement).dataset.run ?? '');
    const tools = runs(this.on).map((run): Button => (run === DIVIDER ? { run } : now.tools.find((t) => t.run === run) ?? { run }));
    setRail({ ...now, tools, off: runs(this.off) });
    this.paint();
  }

  private addLine(): void {
    const now = railNow();
    if (now.tools.length >= RAIL_MOST) return;
    setRail({ ...now, tools: [...now.tools, { run: DIVIDER }] });
    (this.on.lastElementChild as HTMLElement | null)?.focus();
  }

  private addCommand(): void {
    pickFrom({
      kind: 'commands', title: T.addCommand,
      has: (id) => railNow().tools.some((t) => t.run === id),
      toggle: (id) => {
        const now = railNow();
        const have = now.tools.some((t) => t.run === id);
        const off = now.off.filter((r) => r !== id);
        if (have) setRail({ ...now, tools: now.tools.filter((t) => t.run !== id), off: isBuilt(id) ? [...off, id] : off });
        else if (now.tools.length < RAIL_MOST) setRail({ ...now, tools: [...now.tools, buttonFor(id)], off });
      },
    });
  }

  private paint(): void {
    const now = railNow();
    let lines = 0;
    const rows = now.tools.map((b): Row => ({ key: b.run === DIVIDER ? `line-${lines++}` : b.run, b }));
    this.fill(this.on, rows);
    this.fill(this.off, builtTools().filter((t) => !now.tools.some((x) => x.run === t.run)).map((b) => ({ key: b.run, b })));
    this.side.set(now.side);
    this.names.set(now.names);
    this.line.disabled = now.tools.length >= RAIL_MOST;
  }

  private fill(list: HTMLElement, rows: Row[]): void {
    const here = list === this.on;
    patchList(list, rows, {
      key: (r) => r.key,
      create: (r) => {
        const n = el(`<div class="mp-rail-row" role="option" tabindex="-1"><span class="ui-pp-grip" aria-hidden="true">${icon('grip')}</span><span class="mp-rail-icon"></span><span class="mp-rail-name"></span><button class="ui-icon-btn mp-rail-move" type="button" tabindex="-1" data-press></button></div>`);
        n.dataset.run = r.b.run;
        if (isBuilt(r.b.run)) n.dataset.built = 'yes';
        return n;
      },
      update: (n, r) => {
        const line = r.b.run === DIVIDER;
        const face = line ? { icon: 'blank', name: T.divider } : railFace(r.b);
        setClass(n, 'is-line', line);
        setHtml(q(n, '.mp-rail-icon'), icon(face.icon), face.icon);
        setText(q(n, '.mp-rail-name'), face.name);
        setAttr(n, 'aria-label', face.name);
        setAttr(n, 'aria-selected', String(here));
        const b = q(n, '.mp-rail-move');
        const glyph = here ? 'close' : 'add';
        const words = fill(here ? T.takeOff : T.putOn, { name: face.name });
        setHtml(b, icon(glyph), glyph);
        setTitle(b, words);
        setAttr(b, 'aria-label', words);
      },
    });
    const nodes = Array.from(list.children) as HTMLElement[];
    settleRoving(nodes, nodes.find((n) => n === document.activeElement) ?? nodes.find((n) => n.tabIndex === 0));
  }
}

let dialog: RailDialog | null = null;

export function openRailDialog(): void {
  dialog ??= new RailDialog();
  dialog.show();
}

commands.add({ id: 'view.railCustomise', title: T.cmd.title, summary: T.cmd.summary, icon: 'tools', group: S.group.view, run: openRailDialog });
