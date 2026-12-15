import { askAssistant, loadProviders, onProviders, type ProviderState } from '../io/providers';
import { el, q, setDisabled, setHidden, setText } from './dom';
import { A } from './suite-strings';

const W = A.assistant;

/** The dock's Assistant tab: asks the chosen provider's model, which changes the model through FormBlocks' own tools. */
export function mountAssistant(host: HTMLElement, openProviders: () => void): void {
  const root = el(`<div class="ui-assist">
<div class="ui-assist-off" hidden><p class="ui-note"></p><button class="ui-btn" type="button"></button></div>
<p class="ui-note ui-assist-now" role="status"></p>
<div class="ui-assist-log" role="log" aria-live="polite"></div>
<form class="ui-assist-ask"><input class="ui-input" type="text" spellcheck="true" maxlength="8000"><button class="ui-btn ui-btn-primary" type="submit"></button></form>
</div>`);
  const off = q(root, '.ui-assist-off');
  const now = q(root, '.ui-assist-now');
  const log = q(root, '.ui-assist-log');
  const form = q<HTMLFormElement>(root, '.ui-assist-ask');
  const input = q<HTMLInputElement>(form, 'input');
  const send = q<HTMLButtonElement>(form, 'button');
  setText(q(off, 'p'), W.off);
  setText(q(off, 'button'), W.open);
  setText(send, W.ask);
  input.placeholder = W.placeholder;
  input.setAttribute('aria-label', W.placeholder);
  host.append(root);
  let busy = false;

  const paint = (s: ProviderState): void => {
    const p = s.providers.list.find((x) => x.id === s.providers.active);
    setHidden(off, s.assistant.enabled);
    setHidden(form, !s.assistant.enabled);
    setText(now, s.assistant.enabled && p ? `${p.name}${p.model ? `, ${p.model}` : ''}` : '');
  };
  const line = (who: 'you' | 'model' | 'error', text: string): void => {
    const node = el(`<p class="ui-assist-line is-${who}"></p>`);
    setText(node, text);
    log.append(node);
    log.scrollTop = log.scrollHeight;
  };

  q(off, 'button').addEventListener('click', openProviders);
  onProviders(paint);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const question = input.value.trim();
    if (!question || busy) return;
    busy = true;
    setDisabled(send, true);
    input.value = '';
    line('you', question);
    void askAssistant(question)
      .then(
        (r) => {
          const ran = r.steps.filter((s) => s.tool === 'run_command').map((s) => `${s.command}${s.ok ? '' : ` (${W.failed})`}`);
          line('model', `${r.text || W.done}${ran.length ? `\n${ran.join(', ')}` : ''}`);
        },
        (err) => line('error', err instanceof Error ? err.message : String(err)),
      )
      .finally(() => {
        busy = false;
        setDisabled(send, false);
        input.focus();
      });
  });
  void loadProviders().catch((err) => setText(now, err instanceof Error ? err.message : String(err)));
}
