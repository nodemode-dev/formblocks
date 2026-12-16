import { loadProviders, onProviders, providerModels, saveProviders, type ProviderState } from '../io/providers';
import { el, patchList, q, setText } from './dom';
import { fill } from './strings';
import { A } from './suite-strings';

const W = A.ollama;

const setValue = (input: HTMLInputElement | HTMLSelectElement, value: string): void => {
  if (input.value !== value && document.activeElement !== input) input.value = value;
};

/** The Android dock's Ollama tab: an Ollama server by its address (another computer, or Termux on this device), its
 * models, and the chosen one made the Assistant's provider. */
export function mountOllama(host: HTMLElement): void {
  const root = el(`<div class="ui-assist">
<p class="ui-note ui-assist-now" role="status"></p>
<div class="ui-ollama"><label class="ui-ollama-row"><span></span><input class="ui-input" type="url" spellcheck="false"></label><label class="ui-ollama-row"><span></span><select class="ui-input"></select></label></div>
<div class="ui-assist-ask"><button class="ui-btn" type="button"></button></div>
</div>`);
  const said = q(root, '.ui-assist-now');
  const address = q<HTMLInputElement>(root, 'input');
  const pick = q<HTMLSelectElement>(root, 'select');
  const load = q<HTMLButtonElement>(root, '.ui-assist-ask button');
  const labels = root.querySelectorAll<HTMLElement>('.ui-ollama-row > span');
  setText(labels[0] ?? null, W.address);
  setText(labels[1] ?? null, W.model);
  setText(load, W.load);
  host.append(root);
  let state: ProviderState | null = null;
  const fail = (err: unknown): void => setText(said, err instanceof Error ? err.message : String(err));
  const fillModels = (models: string[]): void => patchList(pick, models, {
    key: (m) => m,
    create: () => document.createElement('option'),
    update: (node, m) => {
      const o = node as HTMLOptionElement;
      if (o.value !== m) {
        o.value = m;
        o.textContent = m;
      }
    },
  });

  const paint = (s: ProviderState): void => {
    state = s;
    const o = s.providers.list.find((p) => p.id === 'ollama');
    if (!o) return;
    setValue(address, o.base_url);
    if (o.model && !Array.from(pick.options).some((x) => x.value === o.model)) fillModels([...Array.from(pick.options).map((x) => x.value), o.model]);
    setValue(pick, o.model);
    setText(said, s.providers.active === 'ollama' && o.model ? fill(W.using, { model: o.model }) : '');
  };

  const store = async (change: { base_url?: string; model?: string }, active: boolean): Promise<boolean> => {
    if (!state) return false;
    const list = state.providers.list.map((p) => (p.id === 'ollama' ? { ...p, ...change } : p));
    try {
      await saveProviders({ providers: { active: active ? 'ollama' : state.providers.active, list } });
      return true;
    } catch (err) {
      fail(err);
      return false;
    }
  };

  load.addEventListener('click', () => {
    void store({ base_url: address.value.trim() }, false).then((ok) => {
      if (!ok) return;
      return providerModels('ollama').then((models) => {
        fillModels(models);
        setText(said, models.length ? fill(W.loaded, { n: models.length }) : W.none);
      }, fail);
    });
  });
  pick.addEventListener('change', () => {
    if (pick.value) void store({ base_url: address.value.trim(), model: pick.value }, true);
  });
  onProviders(paint);
  void loadProviders().catch(fail);
}
