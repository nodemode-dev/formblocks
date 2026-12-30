import { el, patchList, q, setAttr, setClass, setHidden, setText, stored, store } from '../dom';
import { emptyState } from '../panel-parts';
import { fill } from '../strings';
import { MN } from '../manual-strings';
import { W } from '../workspace-strings';
import { openWorkspace } from '../workspaces';
import { book } from './book';
import { Hands } from './hands';
import { Mover } from './mover';
import { PageView, thingsOf } from './page';
import type { Thing } from './types';

const POOL = 6;
const ZOOMS = [25, 33, 50, 67, 80, 100, 125, 150, 200, 300, 400];
const KEY = 'formblocks.manualZoom';

export class Stage {
  readonly node = el(`<section class="ui-mn-stage" aria-label="${MN.pages}"><div class="ui-mn-scroll" tabindex="0"><div class="ui-mn-paper"><div class="ui-mn-views"></div><div class="ui-mn-marks"></div></div></div><p class="ui-mn-problem" role="status" hidden></p></section>`);
  readonly scroll = q(this.node, '.ui-mn-scroll');
  readonly paper = q(this.node, '.ui-mn-paper');
  private readonly viewsBox = q(this.node, '.ui-mn-views');
  private readonly marks = q(this.node, '.ui-mn-marks');
  private readonly problem = q(this.node, '.ui-mn-problem');
  private readonly blank = emptyState({ icon: 'book', text: MN.empty, action: { label: W.cmd.build.title, icon: 'wsBuild', run: () => openWorkspace('build') } });
  private readonly pool = new Map<number, PageView>();
  private readonly watchers = new Set<() => void>();
  private readonly mover: Mover;
  private readonly hands: Hands;
  private zoom = Number(stored(KEY)) || 0;
  private things: Thing[] = [];
  private showing = 0;
  scale = 1;

  constructor() {
    this.node.append(this.blank);
    this.hands = new Hands(this);
    this.mover = new Mover(this, this.marks, this.hands);
    new ResizeObserver(() => this.settle()).observe(this.scroll);
    this.scroll.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      this.setZoom(this.scale * 100 * Math.exp(-e.deltaY * 0.002), e);
    }, { passive: false });
    book.on('model', () => {
      for (const v of this.pool.values()) v.dispose();
      this.pool.clear();
    });
    book.on('sheet', () => this.paint());
    book.on('pages', () => { this.settle(); this.paint(); });
    book.on('current', () => this.paint());
    book.on('choice', () => this.paintMarks());
    book.on('layout', () => this.paintMarks());
    book.on('arm', () => setClass(this.node, 'is-armed', book.arm !== null));
    this.paint();
  }

  onZoom(fn: () => void): void { this.watchers.add(fn); }

  get fitted(): boolean { return this.zoom === 0; }

  view(): PageView | null { return this.pool.get(book.current) ?? null; }

  thing(key: string): Thing | null { return this.things.find((t) => t.key === key) ?? null; }

  all(): Thing[] { return this.things; }

  private room(): number {
    const pad = 2 * parseFloat(getComputedStyle(this.scroll).paddingLeft || '0');
    const [w, h] = book.size;
    return Math.max(0.05, Math.min((this.scroll.clientWidth - pad) / w, (this.scroll.clientHeight - pad) / h));
  }

  settle(): void {
    if (!this.scroll.clientWidth) return;
    const [w, h] = book.size;
    this.scale = this.zoom ? (this.zoom / 100) * (96 / 72) : this.room();
    this.paper.style.width = `${Math.round(w * this.scale)}px`;
    this.paper.style.height = `${Math.round(h * this.scale)}px`;
    this.viewsBox.style.transform = `scale(${this.scale})`;
    this.paintMarks();
    book.setWidth(w * this.scale * Math.min(2, window.devicePixelRatio || 1));
    for (const fn of this.watchers) fn();
  }

  percent(): number { return Math.round((this.scale * 72) / 96 * 100); }

  setZoom(percent: number, at?: { clientX: number; clientY: number }): void {
    const box = this.paper.getBoundingClientRect();
    const view = this.scroll.getBoundingClientRect();
    const x = (at?.clientX ?? view.left + view.width / 2) - box.left;
    const y = (at?.clientY ?? view.top + view.height / 2) - box.top;
    const was = this.scale;
    this.zoom = percent ? Math.max(10, Math.min(600, at ? (percent * 72) / 96 : percent)) : 0;
    store(KEY, String(this.zoom));
    this.settle();
    const k = this.scale / was;
    this.scroll.scrollLeft += x * (k - 1);
    this.scroll.scrollTop += y * (k - 1);
  }

  step(by: 1 | -1): void {
    const now = this.percent();
    const next = by > 0 ? ZOOMS.find((z) => z > now + 1) : [...ZOOMS].reverse().find((z) => z < now - 1);
    if (next) this.setZoom(next);
  }

  private paint(): void {
    setHidden(this.blank, !book.empty);
    setHidden(this.paper, book.empty);
    const wrong = !book.empty && book.problem;
    setHidden(this.problem, !wrong);
    if (wrong) setText(this.problem, fill(MN.noWindow, { why: book.problem }));
    if (this.mover.busy) { this.mover.later(() => this.paint()); return; }
    const sheet = book.sheet;
    const page = book.page();
    if (sheet && page && page.number === book.current) {
      const [w, h] = sheet.size;
      if (this.paper.dataset.size !== `${w}x${h}`) {
        this.paper.dataset.size = `${w}x${h}`;
        this.settle();
      }
      let view = this.pool.get(page.number);
      if (!view) {
        view = new PageView();
        this.viewsBox.append(view.node);
      }
      this.pool.delete(page.number);
      this.pool.set(page.number, view);
      view.show(sheet, page);
      this.things = thingsOf(page);
      this.showing = page.number;
    } else this.things = [];
    for (const [n, v] of this.pool) setClass(v.node, 'is-shown', n === book.current);
    for (const [n, v] of this.pool) {
      if (this.pool.size <= POOL) break;
      if (n === book.current) continue;
      this.pool.delete(n);
      v.dispose();
    }
    if (book.chosen) {
      const now = this.thing(book.chosen.key);
      if (now) book.choose(now);
      else if (sheet && this.showing === book.current) book.choose(null);
    }
    this.paintMarks();
  }

  paintMarks(): void {
    this.hands.paint();
    if (this.mover.busy) return;
    const k = this.scale;
    patchList(this.marks, this.things, {
      key: (t) => t.key,
      create: () => el(`<button class="ui-mn-mark" type="button"><i data-h="nw"></i><i data-h="ne"></i><i data-h="sw"></i><i data-h="se"></i><i data-h="from"></i><i data-h="to"></i></button>`),
      update: (n, t) => {
        const [x, y, w, h] = t.rect;
        const s = n.style;
        s.left = `${x * k}px`;
        s.top = `${y * k}px`;
        s.width = `${w * k}px`;
        s.height = `${h * k}px`;
        setAttr(n, 'data-el', t.el);
        for (const [i, end] of (t.ends ?? []).entries()) Object.assign((n.children[4 + i] as HTMLElement).style, { left: `${(end[0] - x) * k}px`, top: `${(end[1] - y) * k}px` });
        const name = MN.items[t.el] ?? t.el;
        setAttr(n, 'aria-label', t.step === null ? name : `${name}, ${fill(MN.stepOn, { n: t.step })}`);
        const on = book.chosen?.key === t.key;
        setAttr(n, 'aria-pressed', String(on));
        setClass(n, 'is-on', on);
      },
    });
  }
}
