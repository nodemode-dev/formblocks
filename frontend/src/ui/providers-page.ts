import { loadProviders, onProviders, providerModels, saveProviders, setProviderKey, type Provider, type ProviderState } from '../io/providers';
import { el, patchList, setDisabled, setHidden, setText } from './dom';
import { fill } from './strings';
import { A } from './suite-strings';

type Row = (words: string, label: string, note: string, control: HTMLElement) => HTMLElement;
type Toggle = (label: string) => HTMLInputElement;

const P = A.providers;

const setValue = (input: HTMLInputElement | HTMLSelectElement, value: string): void => {
  if (input.value !== value && document.activeElement !== input) input.value = value;
};

const option = (): HTMLElement => document.createElement('option');

/** Preferences, Providers: the language model the Assistant uses (the C2 presets or your own), its address, model and key. */
export function providersPage(rows: HTMLElement, row: Row, toggle: Toggle): void {
  const on = toggle(P.on.label);
  const pick = el<HTMLSelectElement>(`<select class="ui-input ui-pref-select" aria-label="${P.pick.label}"></select>`);
  const name = el<HTMLInputElement>(`<input class="ui-input ui-pref-path" type="text" spellcheck="false" autocomplete="off" maxlength="80" aria-label="${P.name.label}">`);
  const address = el<HTMLInputElement>(`<input class="ui-input ui-pref-path" type="url" spellcheck="false" autocomplete="off" aria-label="${P.address.label}">`);
  const model = el<HTMLInputElement>(`<input class="ui-input ui-pref-path" type="text" spellcheck="false" autocomplete="off" list="ui-provider-models" aria-label="${P.model.label}">`);
  const listed = el<HTMLDataListElement>('<datalist id="ui-provider-models"></datalist>');
  const load = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${P.load}</button>`);
  const key = el<HTMLInputElement>(`<input class="ui-input ui-pref-path" type="password" spellcheck="false" autocomplete="off" aria-label="${P.key.label}">`);
  const saveKey = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${P.saveKey}</button>`);
  const clearKey = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${P.clearKey}</button>`);
  const add = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${P.add}</button>`);
  const remove = el<HTMLButtonElement>(`<button class="ui-btn" type="button">${P.remove}</button>`);
  const keySaid = el('<p class="ui-note" role="status"></p>');
  const said = el('<p class="ui-note" role="status"></p>');
  const modelBox = el('<div class="ui-card-row"></div>');
  modelBox.append(model, load, listed);
  const keyBox = el('<div class="ui-card-row"></div>');
  keyBox.append(key, saveKey, clearKey);
  const ownBox = el('<div class="ui-card-row"></div>');
  ownBox.append(add, remove);
  const nameRow = row('provider own name', P.name.label, P.name.note, name);
  rows.append(
    el(`<p class="ui-note ui-pref-lead">${P.lead}</p>`),
    row('assistant on off language model ai', P.on.label, P.on.note, on),
    row('provider opencode anthropic openai xai google openrouter ollama lm studio', P.pick.label, P.pick.note, pick),
    nameRow,
    row('provider address url base', P.address.label, P.address.note, address),
    row('provider model list', P.model.label, P.model.note, modelBox),
    row('provider key api secret', P.key.label, P.key.note, keyBox),
    keySaid,
    ownBox,
    said,
  );
  let state: ProviderState | null = null;
  const fail = (err: unknown): void => setText(said, err instanceof Error ? err.message : String(err));
  const current = (): Provider | undefined => state?.providers.list.find((p) => p.id === pick.value);

  const paint = (s: ProviderState): void => {
    state = s;
    on.checked = s.assistant.enabled;
    patchList(pick, s.providers.list, {
      key: (p) => p.id,
      create: option,
      update: (node, p) => {
        const o = node as HTMLOptionElement;
        if (o.value !== p.id) o.value = p.id;
        setText(o, p.name || p.id);
      },
    });
    if (pick.value !== s.providers.active) pick.value = s.providers.active;
    const p = current();
    if (!p) return;
    const local = p.kind === 'custom' || !!s.presets.find((x) => x.id === p.id)?.local;
    setHidden(nameRow, p.kind !== 'custom');
    setHidden(remove, p.kind !== 'custom');
    setValue(name, p.name);
    setValue(address, p.base_url);
    address.readOnly = !local;
    setValue(model, p.model);
    const k = s.keys.find((x) => x.id === p.id);
    const where = k?.kept === 'keychain' ? P.inKeychain : P.inFile;
    setText(keySaid, k?.error ? k.error : !k?.present ? P.noKey : k.last4 ? fill(P.ending, { said: where, last4: k.last4 }) : where);
    setDisabled(clearKey, !k?.present);
  };

  const store = async (change: (p: Provider) => void): Promise<void> => {
    if (!state) return;
    const list = state.providers.list.map((p) => ({ ...p }));
    const p = list.find((x) => x.id === pick.value);
    if (p) change(p);
    try {
      await saveProviders({ providers: { active: pick.value, list } });
      setText(said, '');
    } catch (err) {
      fail(err);
    }
  };

  on.addEventListener('change', () => { void saveProviders({ assistant: { enabled: on.checked } }).catch(fail); });
  pick.addEventListener('change', () => {
    listed.replaceChildren();
    void store(() => undefined);
  });
  name.addEventListener('change', () => void store((p) => { p.name = name.value.trim(); }));
  address.addEventListener('change', () => { if (!address.readOnly) void store((p) => { p.base_url = address.value.trim(); }); });
  model.addEventListener('change', () => void store((p) => { p.model = model.value.trim(); }));
  load.addEventListener('click', () => {
    const p = current();
    if (!p) return;
    setText(said, P.asking);
    void providerModels(p.id).then((got) => {
      patchList(listed, got, {
        key: (m) => m,
        create: option,
        update: (node, m) => {
          const o = node as HTMLOptionElement;
          if (o.value !== m) o.value = m;
        },
      });
      setText(said, got.length ? fill(P.loaded, { n: got.length }) : P.none);
    }, fail);
  });
  saveKey.addEventListener('click', () => {
    const p = current();
    if (!p || !key.value.trim()) return;
    void setProviderKey(p.id, key.value).then(() => {
      key.value = '';
      setText(said, '');
    }, fail);
  });
  key.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveKey.click(); });
  clearKey.addEventListener('click', () => {
    const p = current();
    if (p) void setProviderKey(p.id, '').catch(fail);
  });
  add.addEventListener('click', () => {
    if (!state) return;
    const used = new Set(state.providers.list.map((p) => p.id));
    let n = 1;
    while (used.has(`custom-${n}`)) n++;
    const id = `custom-${n}`;
    const list = [...state.providers.list, { id, kind: 'custom' as const, name: fill(P.own, { n }), base_url: '', model: '', key_ref: `provider:${id}` }];
    void saveProviders({ providers: { active: id, list } }).catch(fail);
  });
  remove.addEventListener('click', () => {
    const p = current();
    if (!state || p?.kind !== 'custom') return;
    const list = state.providers.list.filter((x) => x.id !== p.id);
    void setProviderKey(p.id, '')
      .catch(() => undefined)
      .then(() => saveProviders({ providers: { active: list[0]?.id ?? '', list } }))
      .catch(fail);
  });
  onProviders(paint);
  void loadProviders().catch(fail);
}
