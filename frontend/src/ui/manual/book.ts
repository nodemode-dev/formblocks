import { api, type RunAnswer } from '../../io/api';
import { live } from '../../io/live';
import { docStore } from '../doc-store';
import { translated } from '../i18n';
import { noticeError } from '../notice';
import { onWorkspace, workspace } from '../workspaces';
import { forget, forgetAll, setDrawing, want } from './artist';
import type { Look, Page, PageInfo, Picked, Place, Point, Preview, StepLayout, StyleCard, Thing, Values } from './types';

export type Scope = 'every' | 'step';
export type Arm = 'detail' | 'note' | 'arrow' | 'parts' | null;
type Tell = 'model' | 'look' | 'pages' | 'sheet' | 'layout' | 'current' | 'choice' | 'arm' | 'picked';

const WIDTHS = [600, 900, 1200, 1600, 2000, 2400];
const SAVE_MS = 60;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function mixed(base: Values, over: Values): Values {
  const out: Values = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = isPlain(v) && isPlain(out[k]) ? mixed(out[k] as Values, v) : v;
  return out;
}

const read = (from: unknown, path: string): unknown => path.split('.').reduce<unknown>((at, k) => (isPlain(at) ? at[k] : undefined), from);
const nested = (path: string, value: unknown): Values => path.split('.').reduceRight<unknown>((v, k) => ({ [k]: v }), value) as Values;

function without(from: Values, path: string): Values {
  const [head = '', ...rest] = path.split('.');
  if (!(head in from)) return from;
  const out = { ...from };
  const inner = rest.length && isPlain(out[head]) ? without(out[head] as Values, rest.join('.')) : null;
  if (inner && Object.keys(inner).length) out[head] = inner;
  else delete out[head];
  return out;
}

class Book {
  look: Look = { style: 'instruction', values: {}, title: '' };
  styles: StyleCard[] = [];
  outline: PageInfo[] = [];
  size: Point = [792, 612];
  title = '';
  sheet: Preview | null = null;
  problem = '';
  current = 2;
  width = 900;
  scope: Scope = 'every';
  arm: Arm = null;
  chosen: Thing | null = null;
  picked: Picked | null = null;
  empty = true;
  /** Rises whenever the pages may read differently: a look, a layout or a model change. */
  edition = 0;
  private wanted = '';
  private readonly layouts = new Map<string, StepLayout[]>();
  private readonly own = new Set<number>();
  private readonly watchers = new Map<Tell, Set<() => void>>();
  private sheets = new Map<number, { edition: number; width: number; p: Preview }>();
  private saveTimer = 0;
  private saving: Promise<void> = Promise.resolve();
  private seen = -1;
  private seenFor = '';
  private started = false;
  private sent = 0;
  private owed = false;
  private opened = 0;
  private shape = '';
  private sliding = false;

  on(what: Tell, fn: () => void): void {
    const set = this.watchers.get(what) ?? new Set();
    set.add(fn);
    this.watchers.set(what, set);
  }

  private tell(...what: Tell[]): void { for (const w of what) for (const fn of this.watchers.get(w) ?? []) fn(); }

  start(): void {
    if (this.started) return;
    this.started = true;
    docStore.onChange(() => this.docMoved());
    live.onState((s) => { if (s === 'open' && workspace() === 'manual') this.refresh(); });
    onWorkspace((id) => {
      setDrawing(id === 'manual');
      if (id === 'manual') this.docMoved();
      else this.setArm(null);
    });
    setDrawing(workspace() === 'manual');
    void this.loadStyles();
    this.docMoved();
  }

  /** Runs something that changes the model; what the model says of it is read once its revision is known as our own. */
  private async sending<T>(run: () => Promise<T>): Promise<T> {
    this.sent += 1;
    try {
      return await run();
    } finally {
      this.sent -= 1;
      if (!this.sent && this.owed) {
        this.owed = false;
        this.docMoved();
      }
    }
  }

  private docMoved(): void {
    if (workspace() !== 'manual' || !docStore.ready) return;
    if (this.sent) {
      this.owed = true;
      return;
    }
    const { revision, submodel, tab } = docStore.state;
    const at = `${tab ?? ''}|${submodel}`;
    if (revision === this.seen && at === this.seenFor) return;
    const mine = this.own.has(revision) && at === this.seenFor;
    const other = at !== this.seenFor;
    if (other) {
      this.sheets.clear();
      this.layouts.clear();
      forgetAll();
      this.edition += 1;
      this.opened = this.edition;
      this.shape = '';
      this.outline = [];
      this.sheet = null;
      this.problem = '';
      this.current = 2;
      this.wanted = '';
      this.chosen = null;
    }
    this.seen = revision;
    this.seenFor = at;
    const empty = !docStore.editing()?.steps.some((s) => s.placements.length);
    const turned = empty !== this.empty;
    this.empty = empty;
    if (other) this.tell('model');
    if (other || turned) this.tell('pages', 'choice');
    if (mine || empty) return;
    void this.reload();
  }

  private async reload(): Promise<void> {
    try {
      const [look] = await Promise.all([api.run('manual.look', {}), this.loadLayout(null)]);
      const l = look.result as Look;
      if (!this.saveTimer && !this.sliding && !this.sent) this.look = { style: l.style, values: l.values, title: l.title };
      this.tell('look');
    } catch (err) {
      noticeError(err);
    }
    this.refresh();
  }

  async loadStyles(): Promise<void> {
    try {
      this.styles = translated(((await api.run('manual.styles', {})).result as { styles: StyleCard[] }).styles, (x) => x.custom);
      this.tell('look');
    } catch (err) {
      noticeError(err);
    }
  }

  private async loadLayout(submodel: string | null): Promise<void> {
    const a = await api.run('manual.layout', submodel ? { submodel } : {});
    this.keepLayout(submodel, a.result as { steps: StepLayout[] });
  }

  private keepLayout(submodel: string | null, found: { steps: StepLayout[] }): void {
    this.layouts.set(submodel ?? '', found.steps);
    this.tell('layout');
  }

  style(): StyleCard | undefined { return this.styles.find((s) => s.id === this.look.style); }

  values(): Values { return mixed(this.style()?.values ?? {}, this.look.values); }

  value<T>(path: string): T | undefined { return read(this.values(), path) as T | undefined; }

  changed(paths: string[]): boolean { return paths.some((p) => read(this.look.values, p) !== undefined); }

  set(path: string, value: unknown, done = true): void { this.merge(nested(path, value), done); }

  merge(over: Values, done = true): void { this.setLook({ values: mixed(this.look.values, over) }, done); }

  reset(paths: string[]): void { this.setLook({ values: paths.reduce(without, this.look.values) }); }

  setLook(next: Partial<Look>, done = true): void {
    this.look = { ...this.look, ...next };
    this.sliding = !done;
    this.tell('look');
    if (done) this.save();
    this.refresh(!done);
  }

  private save(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => { this.saving = this.flush(); }, SAVE_MS);
  }

  /** Waits until the model holds what the window shows. */
  async settled(): Promise<void> {
    if (this.saveTimer) {
      window.clearTimeout(this.saveTimer);
      this.saving = this.flush();
    }
    await this.saving;
  }

  private async flush(): Promise<void> {
    this.saveTimer = 0;
    try {
      await this.sending(async () => this.mine(await api.run('manual.look_set', { style: this.look.style, values: clone(this.look.values), title: this.look.title })));
    } catch (err) {
      noticeError(err);
      void this.reload();
    }
  }

  private mine(a: RunAnswer): void {
    this.own.add(a.revision);
    if (this.own.size > 40) this.own.delete(this.own.values().next().value as number);
  }

  /** Runs a command that changes the manual's layout and shows what comes of it. */
  async change(name: string, params: Record<string, unknown>, submodel: string | null = null): Promise<{ steps: StepLayout[] } | null> {
    try {
      const a = await this.sending(async () => {
        const answer = await api.run(name, submodel ? { ...params, submodel } : params);
        this.mine(answer);
        return answer;
      });
      const found = a.result as { steps: StepLayout[] };
      this.keepLayout(submodel, found);
      this.refresh();
      return found;
    } catch (err) {
      noticeError(err);
      this.tell('sheet');
      return null;
    }
  }

  stepLayout(step: number | null, submodel: string | null): StepLayout | null {
    if (step === null) return null;
    const known = this.layouts.get(submodel ?? '');
    if (!known) {
      if (submodel) void this.loadLayout(submodel).catch(noticeError);
      return null;
    }
    return known[step - 1] ?? null;
  }

  lookParams(): Record<string, unknown> {
    const params: Record<string, unknown> = { style: this.look.style, values: clone(this.look.values) };
    if (this.look.title) params.title = this.look.title;
    return params;
  }

  /** draft: lay the page out at once and draw its new pictures later. */
  refresh(draft = false): void {
    if (this.empty || workspace() !== 'manual') return;
    this.edition += 1;
    this.ask(draft);
    if (!draft) this.tell('current');
  }

  private ask(draft = false): void {
    const page = Math.min(this.current, Math.max(1, this.outline.length || this.current));
    const edition = this.edition;
    want({
      key: 'page', rank: 0, params: { ...this.lookParams(), page, width: this.width, ...(draft ? { draw: false } : {}) },
      got: (p) => {
        if (!draft && edition < this.edition && this.sheet?.from === p.from) return;
        this.problem = '';
        this.keepSheet(p, edition);
        if (!draft && edition === this.edition) this.neighbours();
      },
      failed: (why) => {
        if (/page is from 1 to/.test(why) && page > 1) {
          this.current = 1;
          this.outline = [];
          this.ask();
          return;
        }
        this.problem = why;
        this.tell('sheet');
      },
    });
  }

  private keepSheet(p: Preview, edition: number): void {
    if (edition < this.opened) return;
    this.sheets.set(p.from, { edition, width: p.width, p });
    if (this.sheets.size > 12) this.sheets.delete(this.sheets.keys().next().value as number);
    const shape = JSON.stringify([p.size, p.outline]);
    const turned = shape !== this.shape;
    this.shape = shape;
    this.outline = p.outline;
    this.size = p.size;
    this.title = p.title;
    if (this.wanted) this.findStep();
    if (p.from === this.current) {
      this.sheet = p;
      this.tell('sheet');
    }
    if (turned) this.tell('pages');
  }

  private neighbours(): void {
    for (const page of [this.current + 1, this.current - 1]) {
      if (page < 1 || page > this.outline.length) continue;
      const held = this.sheets.get(page);
      if (held && held.edition === this.edition && held.width === this.width) continue;
      const edition = this.edition;
      want({ key: `near${page > this.current ? '+' : '-'}`, rank: 2, params: { ...this.lookParams(), page, width: this.width }, got: (p) => this.keepSheet(p, edition) });
    }
  }

  page(): Page | null { return this.sheet?.pages[0] ?? null; }

  go(page: number): void {
    const to = Math.max(1, Math.min(this.outline.length || 1, page));
    if (to === this.current) return;
    this.current = to;
    this.chosen = null;
    this.pickParts(null);
    forget('near+');
    forget('near-');
    const held = this.sheets.get(to);
    this.sheet = held?.p ?? null;
    this.tell('current', 'choice', 'sheet');
    if (held?.edition === this.edition && held.width === this.width) this.neighbours();
    this.ask();
  }

  goStep(step: number, submodel: string | null = null): void {
    this.wanted = `${submodel ?? ''}|${step}`;
    this.findStep();
  }

  private findStep(): void {
    const [submodel, step] = this.wanted.split('|');
    const found = this.outline.find((p) => p.steps.some((s) => (s.submodel ?? '') === submodel && s.step === Number(step)));
    this.wanted = '';
    if (found) this.go(found.number);
  }

  setWidth(px: number): void {
    const next = WIDTHS.find((w) => w >= px) ?? WIDTHS[WIDTHS.length - 1] ?? 900;
    if (next === this.width) return;
    this.width = next;
    if (this.sheet && workspace() === 'manual') this.ask();
  }

  choose(thing: Thing | null): void {
    const before = this.chosen;
    this.chosen = thing;
    if (before?.key === thing?.key && before?.zoomed === thing?.zoomed) return;
    this.tell('choice');
  }

  setScope(scope: Scope): void {
    this.scope = scope;
    this.tell('choice');
  }

  setArm(arm: Arm): void {
    if (this.arm === arm) return;
    this.arm = arm;
    this.picked = null;
    this.tell('arm', 'picked');
  }

  pickParts(picked: Picked | null): void {
    this.picked = picked?.parts.length ? picked : null;
    this.tell('picked');
  }

  /** Runs a command on the parts picked on the page. */
  async withPicked(name: string, params: Record<string, unknown> = {}): Promise<boolean> {
    const p = this.picked;
    return p !== null && (await this.change(name, { step: p.step, ids: p.parts.map((x) => x.id), ...params }, p.submodel)) !== null;
  }

  /** What a step says for itself about an element, over the style. */
  ownOf(thing: Thing): Record<string, unknown> | null {
    const s = this.stepLayout(thing.step, thing.submodel);
    if (!s) return null;
    const own = { ...(s.layout[thing.el] ?? {}) };
    if (thing.el === 'picture') for (const k of ['view', 'angle', 'zoom'] as const) if (s[k] !== null) own[k] = s[k];
    return Object.keys(own).length ? own : null;
  }

  layoutValue<T>(thing: Thing, field: string): T | undefined {
    const own = this.ownOf(thing)?.[field];
    return (own ?? this.value(`layout.${thing.el}.${field}`)) as T | undefined;
  }

  /** Places or sizes an element of the page for the step it is on or for every step. */
  arrange(thing: Thing, scope: Scope, over: Record<string, unknown>): void {
    if (scope === 'step' && thing.step !== null) {
      void this.change('manual.step_layout', { step: thing.step, layout: { [thing.el]: over } }, thing.submodel);
      return;
    }
    this.merge({ layout: { [thing.el]: over } });
  }

  async callout(thing: Thing, over: Record<string, unknown>): Promise<void> {
    if (thing.step === null) return;
    const kind = thing.el === 'note' ? 'note' : 'detail';
    if (!thing.auto) {
      await this.change(`manual.${kind}_set`, { step: thing.step, [kind]: thing.n, ...over }, thing.submodel);
      return;
    }
    const found = await this.change('manual.detail_add', { step: thing.step, ids: thing.about, zoom: Math.max(1.5, Math.min(6, thing.zoomed ?? 2.5)), ...over }, thing.submodel);
    const n = found?.steps[thing.step - 1]?.details.length;
    if (n && this.chosen?.key === thing.key) this.choose({ ...thing, key: thing.key.replace(/\|0$/, `|${n}`), n, auto: false });
  }
}

export const book = new Book();
export type { Place };
