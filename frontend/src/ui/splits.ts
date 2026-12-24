import { settings } from '../io/settings';
import { LOOK_EVENT } from './app-look';
import { commands } from './commands';
import { setAttr, setHidden, setTitle, store, stored } from './dom';
import { onShellMounted } from './shell';
import { S, fill } from './strings';
import { isField, revealField, typingIn, whenHandsOff } from './typing';
import { setWorkspace } from './workspaces';

export type Section = 'colours' | 'tabs' | 'details';
type Sized = 'colours' | 'details';
export interface ColumnLayout { colours: number | null; details: number | null; closed: Section[]; tab: string | null }
interface Edge { name: Sized; prop: string; grows: 1 | -1; node: HTMLElement }

const STEP = 16;
const SECTIONS: Section[] = ['colours', 'tabs', 'details'];
const GROWERS: Section[] = ['tabs', 'colours', 'details'];
const MIRROR = 'formblocks.rightColumn';
const FIRST: ColumnLayout = { colours: null, details: null, closed: [], tab: null };
const SAVE_MS = 400;

function length(el: HTMLElement, prop: string): number {
  return parseFloat(getComputedStyle(el).getPropertyValue(prop)) || 0;
}

const height = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 4000 ? v : null);

function readLayout(raw: unknown): ColumnLayout {
  if (!raw || typeof raw !== 'object') return { ...FIRST, closed: [] };
  const r = raw as Record<string, unknown>;
  const closed = Array.isArray(r.closed) ? SECTIONS.filter((s) => (r.closed as unknown[]).includes(s)) : [];
  return { colours: height(r.colours), details: height(r.details), closed, tab: typeof r.tab === 'string' ? r.tab : null };
}

function fromMirror(): ColumnLayout {
  try {
    const kept = stored(MIRROR);
    if (kept) return readLayout(JSON.parse(kept));
  } catch { return { ...FIRST, closed: [] }; }
  const old = (key: string): number | null => height(Math.round(parseFloat(stored(key) ?? '')));
  return { ...FIRST, closed: [], colours: old('formblocks.split.colours'), details: old('formblocks.split.details') };
}

const sameLayout = (a: ColumnLayout, b: ColumnLayout): boolean => JSON.stringify(a) === JSON.stringify(b);

let layout = fromMirror();
const opened: Section[] = [];
let squeezed = new Set<Section>();
let apply: () => void = () => undefined;
const listeners = new Set<(l: ColumnLayout) => void>();
let saving = 0;
let synced = false;

export const columnLayout = (): ColumnLayout => layout;
export const isFolded = (s: Section): boolean => layout.closed.includes(s) || squeezed.has(s);

export function onColumn(fn: (l: ColumnLayout) => void): void { listeners.add(fn); }

function keep(next: ColumnLayout, engine = true): void {
  layout = next;
  store(MIRROR, JSON.stringify(next));
  if (!engine || !synced) return;
  window.clearTimeout(saving);
  saving = window.setTimeout(() => { void settings.set({ right_column: layout }); }, SAVE_MS);
}

export function keepTab(tab: string): void {
  if (layout.tab !== tab) keep({ ...layout, tab });
}

export function openSection(s: Section): void {
  setWorkspace('build');
  if (!isFolded(s)) return;
  opened.splice(0, opened.length, ...opened.filter((o) => o !== s), s);
  if (layout.closed.includes(s)) keep({ ...layout, closed: layout.closed.filter((c) => c !== s) });
  apply();
}

export function toggleSection(s: Section): void {
  if (isFolded(s)) { openSection(s); return; }
  keep({ ...layout, closed: SECTIONS.filter((c) => c === s || layout.closed.includes(c)) });
  apply();
}

commands.add({
  id: 'view.layout_reset',
  title: S.column.reset.title,
  summary: S.column.reset.summary,
  icon: 'columns',
  group: S.group.view,
  run: () => {
    opened.splice(0);
    keep({ ...FIRST, closed: [], tab: layout.tab });
    apply();
  },
});

settings.onChange((s) => {
  if (synced) return;
  synced = true;
  const theirs = readLayout(s.right_column);
  if (sameLayout(theirs, layout)) return;
  if (sameLayout(theirs, FIRST)) { keep(layout); return; }
  if (document.body.classList.contains('app-ready')) { store(MIRROR, JSON.stringify(theirs)); return; }
  keep(theirs, false);
  apply();
  for (const fn of listeners) fn(layout);
});

onShellMounted(({ hosts }) => {
  const right = hosts.right;
  const edge = (name: Edge['name'], grows: Edge['grows'], label: string): Edge => {
    const node = document.createElement('div');
    node.className = `ui-split ui-split-${name}`;
    node.tabIndex = 0;
    node.setAttribute('role', 'separator');
    node.setAttribute('aria-orientation', 'horizontal');
    node.setAttribute('aria-label', label);
    node.title = S.split.hint;
    right.insertBefore(node, right.querySelector(`.ui-sec[data-sec="${name === 'colours' ? 'tabs' : 'details'}"]`));
    return { name, prop: `--ui-${name}-h`, grows, node };
  };
  const edges = [edge('colours', 1, S.split.colours), edge('details', -1, S.split.details)];
  const sections = Object.fromEntries(SECTIONS.map((s) => [s, right.querySelector<HTMLElement>(`.ui-sec[data-sec="${s}"]`)!])) as Record<Section, HTMLElement>;
  const bodies = Object.fromEntries(SECTIONS.map((s) => [s, sections[s].querySelector<HTMLElement>('.ui-sec-body')!])) as Record<Section, HTMLElement>;
  const host = (e: Edge): HTMLElement => sections[e.name];
  let left: Section | null = null;
  const typedIn = (): Section | null => SECTIONS.find((s) => typingIn(bodies[s])) ?? left;

  const measure = (): { size: Record<Section, number>; least: Record<Section, number>; grow: Section | null; squeeze: Set<Section> } => {
    const tall = right.clientHeight;
    const headH = length(right, '--sec-head-h');
    const head: Record<Section, number> = { colours: headH, tabs: length(right, '--tab-h'), details: headH };
    const least: Record<Section, number> = { colours: length(right, '--colours-min'), tabs: length(right, '--tabs-min'), details: length(right, '--details-min') };
    const most: Record<Section, number> = { colours: length(right, '--colours-max'), tabs: Infinity, details: length(right, '--details-max') };
    const want: Record<Section, number> = { colours: layout.colours ?? length(right, '--colours-h'), tabs: 0, details: layout.details ?? length(right, '--details-h') };
    const open = SECTIONS.filter((s) => !layout.closed.includes(s));
    const typed = typedIn();
    const held = typed && open.includes(typed) ? typed : null;
    let grow = GROWERS.find((s) => open.includes(s)) ?? null;
    const size = {} as Record<Section, number>;
    for (const s of SECTIONS) size[s] = !open.includes(s) ? head[s] : s === grow ? least[s] : Math.min(most[s], Math.max(least[s], want[s]));
    const order = (['details', 'colours'] as Section[]).filter((s) => open.includes(s) && s !== grow).sort((a, b) => Number(a === held) - Number(b === held) || opened.indexOf(a) - opened.indexOf(b));
    let over = SECTIONS.reduce((sum, s) => sum + size[s], 0) - tall;
    for (const s of order) {
      if (over <= 0) break;
      const cut = Math.min(over, size[s] - least[s]);
      size[s] -= cut;
      over -= cut;
    }
    const squeeze = new Set<Section>();
    for (const s of order) {
      if (over <= 0 || s === held) break;
      over -= size[s] - head[s];
      size[s] = head[s];
      squeeze.add(s);
    }
    const step: Record<Section, number> = { colours: length(right, '--swatch-step'), tabs: 0, details: length(right, '--details-row-h') };
    if (held && over > 0) {
      grow = held;
      const others = SECTIONS.filter((s) => s !== held);
      for (const s of others) if (open.includes(s)) { size[s] = head[s]; squeeze.add(s); }
      if (tall - others.reduce((sum, s) => sum + size[s], 0) < head[held] + step.details * 2) for (const s of others) size[s] = 0;
      size[held] = Math.max(0, tall - others.reduce((sum, s) => sum + size[s], 0));
    }
    for (const s of order) if (s !== grow && !squeeze.has(s) && step[s] > 0) size[s] = least[s] + Math.floor((size[s] - least[s]) / step[s]) * step[s];
    return { size, least, grow, squeeze };
  };

  const setVar = (prop: string, value: string): void => {
    if (right.style.getPropertyValue(prop) !== value) right.style.setProperty(prop, value);
  };

  apply = (): void => {
    const { size, grow, squeeze } = measure();
    squeezed = squeeze;
    for (const s of SECTIONS) {
      const fold = layout.closed.includes(s) ? 'closed' : squeeze.has(s) ? 'squeezed' : 'open';
      setVar(`--ui-${s}-row`, s === grow ? 'minmax(0, 1fr)' : `${Math.round(size[s])}px`);
      setAttr(sections[s], 'data-fold', fold);
      const name = S.column[s];
      for (const b of sections[s].querySelectorAll<HTMLElement>(`[data-fold="${s}"]`)) {
        setAttr(b, 'aria-expanded', String(fold === 'open'));
        setTitle(b, fill(fold === 'open' ? S.column.fold : fold === 'closed' ? S.column.open : S.column.squeezed, { name }));
      }
      const panes = s === 'tabs' ? Array.from(bodies.tabs.querySelectorAll<HTMLElement>('.ui-tabpanel')) : [bodies[s]];
      for (const p of panes) if (p.inert !== (fold !== 'open')) p.inert = fold !== 'open';
    }
    for (const e of edges) {
      setVar(e.prop, `${Math.round(size[e.name])}px`);
      setHidden(e.node, isFolded(e.name) || e.name === grow);
      setAttr(e.node, 'aria-valuenow', String(Math.round(size[e.name])));
    }
  };

  const set = (e: Edge, want: number, persist: boolean): void => {
    const { size, least, grow } = measure();
    const others = SECTIONS.reduce((sum, s) => (s === e.name ? sum : sum + (s === grow ? least[s] : size[s])), 0);
    const lo = length(right, `--${e.name}-min`);
    const hi = Math.min(length(right, `--${e.name}-max`), right.clientHeight - others);
    const next = Math.round(Math.max(lo, Math.min(hi, want)));
    if (layout[e.name] !== next) layout = { ...layout, [e.name]: next };
    apply();
    if (persist) keep(layout);
  };

  const reset = (e: Edge): void => {
    keep({ ...layout, [e.name]: null });
    apply();
  };

  right.addEventListener('click', (event) => {
    const s = (event.target as HTMLElement).closest<HTMLElement>('button[data-fold]')?.dataset.fold as Section | undefined;
    if (s && SECTIONS.includes(s)) toggleSection(s);
  });

  apply();
  for (const e of edges) {
    let start = 0;
    let from = 0;
    e.node.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      e.node.setPointerCapture(event.pointerId);
      start = event.clientY;
      from = host(e).offsetHeight;
      e.node.classList.add('is-dragging');
    });
    e.node.addEventListener('pointermove', (event) => {
      if (!e.node.hasPointerCapture(event.pointerId)) return;
      set(e, from + (event.clientY - start) * e.grows, false);
    });
    const end = (event: PointerEvent): void => {
      if (!e.node.hasPointerCapture(event.pointerId)) return;
      e.node.releasePointerCapture(event.pointerId);
      e.node.classList.remove('is-dragging');
      set(e, host(e).offsetHeight, true);
    };
    e.node.addEventListener('pointerup', end);
    e.node.addEventListener('pointercancel', end);
    e.node.addEventListener('dblclick', () => reset(e));
    e.node.addEventListener('keydown', (event) => {
      const unit = length(right, e.name === 'colours' ? '--swatch-step' : '--details-row-h') || STEP;
      const by = event.key === 'ArrowDown' ? unit : event.key === 'ArrowUp' ? -unit : 0;
      if (!by) return;
      event.preventDefault();
      event.stopPropagation();
      set(e, host(e).offsetHeight + by * e.grows, true);
    });
  }
  const release = whenHandsOff(() => { left = null; apply(); });
  right.addEventListener('focusin', (event) => { if (isField(event.target)) release(); });
  right.addEventListener('focusout', (event) => {
    const field = event.target;
    if (!isField(field)) return;
    left = SECTIONS.find((s) => bodies[s].contains(field)) ?? null;
    release();
  });
  new ResizeObserver(() => {
    apply();
    revealField(right);
    if (left) release();
  }).observe(right);
  document.addEventListener(LOOK_EVENT, () => apply());
});
