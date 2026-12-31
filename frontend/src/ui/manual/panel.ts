import { el, setClass, setHidden } from '../dom';
import { XT } from '../extra-strings';
import { colourField, iconAction, panelRow, panelSection, segmented, selectField, sliderField, toggleField, type PanelSection } from '../panel-parts';
import { S } from '../strings';
import { MN } from '../manual-strings';
import { book } from './book';
import { cubeField, follow, placeField, repaintControls, valueChoice, valueSelect, valueSlider, valueToggle } from './controls';
import { exportBox } from './export';
import { styleGallery, styleTools } from './styles-box';

const T = S.manual;
const PAGE_SIZES: Record<string, [number, number]> = { letter: [612, 792], 'letter-wide': [792, 612], a4: [595, 842], 'a4-wide': [842, 595], a6: [298, 420], square: [612, 612], screen: [960, 540] };
const choices = (words: Record<string, string>, hints?: Record<string, string>): Array<{ value: string; label: string; title?: string }> => Object.entries(words).map(([value, label]) => ({ value, label, ...(hints?.[value] ? { title: hints[value] } : {}) }));

function section(name: keyof typeof MN.sections, open: boolean, paths: string[], ...rows: HTMLElement[]): PanelSection {
  const s = panelSection({ title: MN.sections[name], keep: `manual.${name}`, open });
  s.body.append(...rows);
  if (paths.length) {
    const reset = iconAction({ label: MN.reset, icon: 'restart', title: MN.resetHint, run: () => book.reset(paths) });
    s.actions.append(reset);
    follow(() => {
      const on = book.changed(paths);
      setHidden(reset, !on);
      s.setSummary(on ? MN.changed : '');
    });
  }
  return s;
}

function colour(label: string, path: string): HTMLElement {
  const c = colourField({ label, value: '#ffffff', onInput: (v) => book.set(path, v, false), onChange: (v) => book.set(path, v) });
  follow(() => { const v = book.value<string>(path); if (v && v.toLowerCase() !== c.value()) c.set(v); });
  return panelRow(label, c).node;
}

function face(label: string, path: string): HTMLElement {
  const names: Record<string, string> = { Inter: 'sans', 'Source Sans 3': 'sans3', 'Source Serif 4': 'serif', 'JetBrains Mono': 'mono' };
  return valueSelect(label, path, choices(MN.faces), () => {
    const v = book.value<string | string[]>(path);
    return Array.isArray(v) ? names[v[0] ?? ''] ?? '' : v ?? 'sans';
  });
}

function pageSize(): HTMLElement {
  return valueSelect(T.pageSize, 'page', choices(T.pages), () => {
    const p = book.value<string | number[]>('page');
    if (typeof p === 'string') return p;
    return Object.entries(PAGE_SIZES).find(([, [w, h]]) => Math.abs(w - (p?.[0] ?? 0)) < 1 && Math.abs(h - (p?.[1] ?? 0)) < 1)?.[0] ?? '';
  });
}

function perPage(): HTMLElement {
  const c = segmented({ label: T.perPageLabel, value: '1', options: ['1', '2', '3', '4', '6'].map((v) => ({ value: v, label: v })), onChange: (v) => book.merge({ per_page: Number(v), columns: Number(v) >= 4 ? 2 : 1 }) });
  follow(() => c.set(String(book.value('per_page') ?? 1)));
  return panelRow(T.perPageLabel, c).node;
}

function views(): HTMLElement {
  const node = selectField({ label: T.view, value: 'corner', options: choices(MN.views), onChange: (v) => book.merge({ view: v, angle: null }) });
  follow(() => node.set(book.value<string>('view') ?? 'corner'));
  return panelRow(T.view, node).node;
}

function depth(): HTMLElement {
  const label = T.projections.perspective ?? '';
  const c = toggleField({ label, value: false, onChange: (on) => book.set('projection', on ? 'perspective' : 'orthographic') });
  follow(() => c.set(book.value('projection') === 'perspective'));
  return panelRow(label, c).node;
}

function columns(): HTMLElement {
  const c = selectField({ label: MN.columns, value: '0', options: [{ value: '0', label: MN.auto }, ...[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))], onChange: (v) => book.set('layout.parts.columns', Number(v)) });
  follow(() => c.set(String(book.value('layout.parts.columns') ?? 0)));
  return panelRow(MN.columns, c).node;
}

function titleRow(): HTMLElement {
  const f = el<HTMLInputElement>(`<input class="ui-input" type="text" maxlength="120" spellcheck="false" placeholder="${T.titlePlaceholder}" aria-label="${T.titleLabel}">`);
  f.addEventListener('change', () => book.setLook({ title: f.value.trim() }));
  follow(() => { if (document.activeElement !== f && f.value !== book.look.title) f.value = book.look.title; });
  return panelRow(T.titleLabel, f).node;
}

function callouts(): HTMLElement[] {
  const zoom = sliderField({ label: MN.size, min: 10, max: 60, value: 27, unit: '%', onInput: (v) => book.set('layout.details.size', v, false), onChange: (v) => book.set('layout.details.size', v) });
  follow(() => zoom.set(Number(book.value('layout.details.size') ?? 27)));
  return [
    valueToggle(MN.autoDetails, 'auto_details'),
    valueChoice(MN.shape, 'layout.details.shape', choices(MN.shapes)),
    panelRow(MN.size, zoom).node,
    valueSlider(MN.noteSize, 'layout.notes.size', { min: 6, max: 28, step: 0.5, unit: 'pt' }),
  ];
}

export function lookPanel(): HTMLElement {
  const box = el('<div class="ui-pp ui-mn-right"></div>');
  const scroll = el('<div class="ui-pp-scroll"></div>');
  const own = (...keys: string[]): string[] => keys;
  const style = section('style', true, []);
  const gallery = styleGallery(() => style.isOpen());
  style.body.append(gallery.node, styleTools());
  const flat = valueToggle(MN.flat, 'flat');
  follow(() => setClass(flat, 'is-off', !['front', 'back', 'left', 'right'].includes(book.value<string>('view') ?? '') || !!book.value('angle')));
  const halo = valueChoice(MN.halo, 'layout.outline.halo', choices(MN.halos));
  halo.title = MN.haloHint;
  const worn = valueToggle(XT.manual.materials, 'layout.picture.materials');
  worn.title = XT.manual.materialsHint;
  const folio = ['top-left', 'top', 'top-right', 'bottom-left', 'bottom', 'bottom-right'];
  scroll.append(
    style.node,
    section('picture', true, own('view', 'angle', 'flat', 'projection', 'look', 'fade', 'layout.picture'),
      views(), cubeField(), flat,
      valueChoice(MN.scale, 'layout.picture.zoom', choices(MN.scales, MN.scaleHints)),
      valueSlider(MN.fill, 'layout.picture.size', { min: 50, max: 100, unit: '%' }),
      valueSlider(XT.manual.edges, 'layout.picture.edges', { min: 0, max: 4, step: 0.1, unit: 'pt' }),
      worn,
      valueChoice(T.pictureLabel, 'look', choices(T.looks)),
      depth(),
      valueToggle(T.switches.fade ?? '', 'fade')).node,
    section('parts', false, own('callout_look', 'part_numbers', 'layout.parts'),
      valueChoice(MN.look, 'callout_look', choices(T.calloutLooks), true),
      placeField(MN.place, 'layout.parts.place', undefined, { 'left-column': 'left', 'right-column': 'right' }),
      valueSlider(MN.room, 'layout.parts.size', { min: 15, max: 100, unit: '%' }),
      valueSlider(MN.partSize, 'layout.parts.picture', { min: 16, max: 160, unit: 'pt' }),
      valueSlider(MN.countSize, 'layout.parts.count', { min: 6, max: 36, step: 0.5, unit: 'pt' }),
      columns(), valueToggle(MN.partNumbers, 'part_numbers')).node,
    section('number', false, own('number', 'layout.number'),
      valueSelect(MN.look, 'number', choices(T.numbers)),
      placeField(MN.place, 'layout.number.place'),
      valueSlider(MN.size, 'layout.number.size', { min: 8, max: 140, unit: 'pt' })).node,
    section('fresh', false, own('outline', 'highlight', 'explode', 'layout.outline'),
      valueToggle(T.switches.outline ?? '', 'outline'), colour(T.colourNames.highlight ?? '', 'highlight'),
      valueSlider(MN.width, 'layout.outline.width', { min: 0.4, max: 6, step: 0.1, unit: 'pt' }), halo,
      valueToggle(T.switches.explode ?? '', 'explode')).node,
    section('callouts', false, own('auto_details', 'layout.details', 'layout.notes'), ...callouts()).node,
    section('page', false, own('page', 'per_page', 'columns', 'margin', 'corner', 'layout.page_number', 'layout.title'),
      pageSize(), perPage(), valueSlider(MN.margin, 'margin', { min: 8, max: 120, unit: 'pt' }), valueSlider(MN.corner, 'corner', { min: 0, max: 40, unit: 'pt' }),
      valueChoice(MN.items.page_number ?? '', 'layout.page_number.look', choices(MN.pageLooks), true),
      placeField(MN.place, 'layout.page_number.place', folio),
      valueToggle(MN.pageTitle, 'layout.title.shown')).node,
    section('cover', false, own('cover', 'final_views'),
      titleRow(), valueChoice(MN.coverLook, 'cover', choices(MN.covers), true), valueToggle(T.switches.final_views ?? '', 'final_views')).node,
    section('colours', false, own('palette', 'display', 'text'),
      ...(['paper', 'ink', 'accent', 'tint', 'light'] as const).map((k) => colour(T.colourNames[k] ?? k, `palette.${k}`)),
      face(MN.headFace, 'display'), face(MN.textFace, 'text')).node,
  );
  box.append(exportBox(), scroll);
  style.node.querySelector('.ui-sec-toggle')?.addEventListener('click', () => gallery.look());
  book.on('look', repaintControls);
  return box;
}
