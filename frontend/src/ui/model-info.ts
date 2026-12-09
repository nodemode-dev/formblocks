import '../styles/info.css';
import { api, ApiError } from '../io/api';
import { library } from '../io/library';
import { commands } from './commands';
import { docStore } from './doc-store';
import { el, escapeHtml, patchList, q, setHidden, setText, setTitle } from './dom';
import { I } from './model-info-strings';
import { noticeError } from './notice';
import { runCommand } from './run';
import { S, fill } from './strings';
import { currentTab, onTabShown, showTab, tabHost } from './tabs';

interface Size { studs: { across: number; deep: number }; bricks: number; plates: number; mm: { across: number; deep: number; high: number } }
interface Missing { part: string; file: string; count: number }
interface Info {
  name: string;
  title: string;
  author: string;
  licence: string;
  path: string | null;
  kind: string | null;
  builtWith: string | null;
  library: string | null;
  counts: Record<string, number | null>;
  size: Size | null;
  missingParts: Missing[];
  licences: string[];
}

type Field = 'name' | 'title' | 'author';
const FIELDS: Array<[Field, string, string]> = [['name', I.name, I.nameHint], ['title', I.description, I.descriptionHint], ['author', I.author, '']];
const FACTS: Array<[string, string]> = [['path', I.path], ['format', I.format], ['savedWith', I.savedWith], ['library', I.library]];
const COUNTS: Array<[string, string]> = [
  ['placements', I.placements], ['parts', I.parts], ['differentParts', I.different], ['colours', I.colours], ['pairs', I.pairs],
  ['submodels', I.submodels], ['steps', I.steps], ['missing', I.missingCount], ['overlaps', I.overlaps],
];
const SIZES: Array<[string, string]> = [['across', I.across], ['deep', I.deep], ['high', I.high]];

const fact = (key: string, label: string): string => `<dt>${label}</dt><dd data-v="${key}"></dd>`;

function panel(): string {
  const field = ([key, label, hint]: [Field, string, string]): string => [
    '<label class="ui-info-field">',
    `<span class="ui-info-label">${label}</span>`,
    `<input class="ui-input" type="text" data-field="${key}" maxlength="200" spellcheck="false" autocomplete="off" title="${escapeHtml(hint ? `${hint}. ${I.enterToSet}` : I.enterToSet)}">`,
    '</label>',
  ].join('');
  return [
    `<div class="ui-info" aria-label="${I.label}">`,
    `<section class="ui-info-group"><h3 class="ui-info-h">${I.model}</h3>`,
    FIELDS.map(field).join(''),
    `<label class="ui-info-field"><span class="ui-info-label">${I.licence}</span><select class="ui-input" data-field="licence"><option value="">${I.noLicence}</option></select></label>`,
    '<p class="ui-note ui-info-differs" aria-live="polite"></p>',
    '</section>',
    `<section class="ui-info-group"><h3 class="ui-info-h">${I.counts}</h3><dl class="ui-info-facts ui-info-nums">${COUNTS.map(([k, l]) => fact(k, l)).join('')}</dl></section>`,
    `<section class="ui-info-group"><h3 class="ui-info-h">${I.size}</h3><dl class="ui-info-facts">${SIZES.map(([k, l]) => fact(k, l)).join('')}</dl></section>`,
    `<section class="ui-info-group"><h3 class="ui-info-h">${I.file}</h3><dl class="ui-info-facts">${FACTS.map(([k, l]) => fact(k, l)).join('')}</dl></section>`,
    `<section class="ui-info-group"><h3 class="ui-info-h">${I.missing}</h3><p class="ui-note ui-info-none"></p><ul class="ui-info-missing"></ul></section>`,
    `<section class="ui-info-group"><h3 class="ui-info-h">${I.plan}</h3><p class="ui-note ui-info-plan"></p></section>`,
    '</div>',
  ].join('');
}

function planText(p: Record<string, unknown>): string {
  const lines: string[] = [];
  const say = (label: string, value: unknown): void => { if (value !== undefined && value !== null && value !== '') lines.push(`${label}: ${String(value)}`); };
  say(I.planWords.title, p['title']);
  say(I.planWords.goal, p['goal']);
  say(I.planWords.builder, p['builder']);
  const foot = p['footprint'];
  if (Array.isArray(foot)) say(I.planWords.footprint, `${foot[0]} x ${foot[1]} studs`);
  say(I.planWords.height, p['height'] !== undefined ? `${String(p['height'])} bricks` : undefined);
  for (const key of ['sections', 'submodels', 'steps'] as const) {
    const list = p[key];
    if (Array.isArray(list) && list.length) lines.push(`${I.planWords[key]}:`, ...list.map((t) => `  ${String(t)}`));
  }
  say(I.planWords.notes, p['notes']);
  lines.push(p['agreed'] ? I.planWords.agreed : I.planWords.notAgreed);
  return lines.join('\n');
}

const number = (n: number): string => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));

function sizeText(s: Size | null, axis: string): string {
  if (!s) return I.nothing;
  if (axis === 'high') return fill(I.bricks, { n: number(s.bricks), plates: number(s.plates), mm: number(s.mm.high) });
  const a = axis as 'across' | 'deep';
  return fill(I.studs, { n: number(s.studs[a]), mm: number(s.mm[a]) });
}

commands.add({ id: 'info.show', title: I.cmdShow.title, summary: I.cmdShow.summary, icon: 'info', group: S.group.model, run: () => showTab('info') });

tabHost('info', (host) => {
  host.innerHTML = panel();
  const inputs = Object.fromEntries(FIELDS.map(([k]) => [k, q<HTMLInputElement>(host, `input[data-field="${k}"]`)])) as Record<Field, HTMLInputElement>;
  const licence = q<HTMLSelectElement>(host, 'select[data-field="licence"]');
  const values = new Map(Array.from(host.querySelectorAll<HTMLElement>('dd[data-v]')).map((d) => [d.dataset.v ?? '', d]));
  const none = q(host, '.ui-info-none');
  const missing = q(host, '.ui-info-missing');
  const differs = q(host, '.ui-info-differs');
  let info: Info | null = null;

  const paintDiffers = (): void => {
    const file = info?.path?.split(/[\\/]/).pop() ?? '';
    const stem = (n: string): string => n.replace(/\.[^.]*$/, '').toLowerCase();
    const on = !!info && !!file && stem(file) !== stem(info.name);
    setText(differs, on && info ? fill(I.differs, { file, name: info.name }) : '');
    setTitle(differs, on && info ? fill(I.differsHint, { file, name: info.name }) : '');
  };

  const put = (key: string, text: string): void => {
    const node = values.get(key);
    if (!node) return;
    setText(node, text);
    setTitle(node, text);
  };

  const paintField = (k: Field): void => {
    const input = inputs[k];
    const v = info ? info[k] : '';
    if (document.activeElement !== input && input.value !== v) input.value = v;
    input.disabled = !info;
  };

  const paintLicences = (list: string[]): void => {
    const have = Array.from(licence.options).slice(1).map((o) => o.value);
    if (have.join('|') !== list.join('|')) {
      for (const o of Array.from(licence.options).slice(1)) o.remove();
      for (const name of list) licence.append(el<HTMLOptionElement>(`<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`));
    }
    const v = info?.licence ?? '';
    const known = list.find((n) => n.toLowerCase() === v.toLowerCase()) ?? '';
    if (document.activeElement !== licence && licence.value !== known) licence.value = known;
    licence.disabled = !info;
  };

  const paint = (): void => {
    for (const [k] of FIELDS) paintField(k);
    paintLicences(info?.licences ?? []);
    paintDiffers();
    const a = info;
    put('path', a ? a.path ?? I.notSaved : '');
    put('format', a ? (a.kind ? I.kinds[a.kind] ?? a.kind : I.notSaved) : '');
    put('savedWith', a ? a.builtWith ?? I.notRecorded : '');
    put('library', a ? a.library ?? I.noLibrary : '');
    for (const [k] of COUNTS) {
      const n = a?.counts[k];
      put(k, !a ? '' : n === null || n === undefined ? I.needsLibrary : String(n));
    }
    for (const [k] of SIZES) put(k, a ? sizeText(a.size, k) : '');
    const lost = a?.missingParts ?? [];
    setText(none, a && !lost.length ? I.noneMissing : '');
    setHidden(none, !a || lost.length > 0);
    patchList(missing, lost, {
      key: (m) => m.part.toLowerCase(),
      create: () => el('<li class="ui-info-lost"><span class="ui-info-lost-num"></span><span class="ui-info-lost-count"></span></li>'),
      update: (node, m) => {
        setText(q(node, '.ui-info-lost-num'), m.part);
        setText(q(node, '.ui-info-lost-count'), fill(I.needs, { n: m.count }));
        setTitle(node, `${m.file} · ${fill(I.needs, { n: m.count })}`);
      },
    });
  };

  let busy = false;
  let again = false;
  let loaded = '';
  let edits = 0;
  const want = (): string => {
    const s = docStore.state;
    return JSON.stringify([edits, s.path, s.kind, library.status?.update ?? '', !!library.status?.index_ready]);
  };

  const load = async (): Promise<void> => {
    if (busy) { again = true; return; }
    busy = true;
    try {
      do {
        again = false;
        const asked = want();
        const got = await api.run('model.info', { table: false });
        info = got.result as Info;
        loaded = asked;
        paint();
      } while (again);
    } catch (err) {
      loaded = '';
      if (!(err instanceof ApiError && err.status === 0)) noticeError(err);
    } finally {
      busy = false;
    }
  };

  const refresh = (): void => {
    if (currentTab() !== 'info' || !docStore.ready) return;
    if (want() !== loaded) void load();
  };

  const commit = async (k: Field): Promise<void> => {
    const input = inputs[k];
    if (!info) return;
    const next = input.value.trim();
    const was = info[k];
    if (next === was) { input.value = was; return; }
    const ok = k === 'name'
      ? await runCommand('submodel.rename', { name: info.name, new_name: next })
      : await runCommand('model.set_info', { [k]: next });
    if (!ok) { input.value = info[k]; return; }
    edits++;
    refresh();
  };

  for (const [k] of FIELDS) {
    const input = inputs[k];
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
      if (e.key === 'Escape') { e.preventDefault(); input.value = info ? info[k] : ''; input.blur(); }
    });
    input.addEventListener('change', () => { void commit(k); });
  }
  licence.addEventListener('change', () => {
    void runCommand('model.set_info', { licence: licence.value }).then((ok) => {
      if (!ok) paintLicences(info?.licences ?? []);
      edits++;
      refresh();
    });
  });

  const planNote = q(host, '.ui-info-plan');
  let planAsked = -1;
  const loadPlan = async (): Promise<void> => {
    const revision = docStore.state.revision;
    if (currentTab() !== 'info' || revision === planAsked) return;
    planAsked = revision;
    try {
      const got = await api.run('plan.get');
      const p = (got.result as { plan: Record<string, unknown> | null }).plan;
      setText(planNote, p ? planText(p) : I.noPlan);
    } catch {
      planAsked = -1;
    }
  };

  docStore.onChange((change) => {
    if (change.reset || change.submodels || change.touched.size || change.removed.size) edits++;
    refresh();
    void loadPlan();
  });
  onTabShown((tab) => { if (tab === 'info') void loadPlan(); });
  library.onChange(() => refresh());
  onTabShown((tab) => { if (tab === 'info') refresh(); });
  paint();
  refresh();
});
