import { ask, bridge } from './android';
import { el, patchList, q, setHidden, setText } from './dom';
import { fill } from './strings';
import { A } from './suite-strings';

const W = A.termux;

interface Agent { id: string; program: string; label: string }
interface State { installed: boolean; permitted: boolean; answered: boolean; agents: Agent[]; steps: string[]; note: string }

/** The Android dock's Termux tab: only the agents Termux reports on its PATH, or the two setup steps. */
export function mountTermux(host: HTMLElement): void {
  const root = el(`<div class="ui-assist">
<p class="ui-note ui-termux-lead"></p>
<p class="ui-note ui-assist-now" role="status"></p>
<div class="ui-termux-body"><ol class="ui-termux-steps" hidden></ol><div class="ui-termux-agents"></div></div>
<div class="ui-assist-ask"><button class="ui-btn" type="button" data-a="allow" hidden></button><button class="ui-btn" type="button" data-a="again"></button></div>
</div>`);
  const said = q(root, '.ui-assist-now');
  const steps = q(root, '.ui-termux-steps');
  const list = q(root, '.ui-termux-agents');
  const allow = q<HTMLButtonElement>(root, '[data-a="allow"]');
  const again = q<HTMLButtonElement>(root, '[data-a="again"]');
  setText(q(root, '.ui-termux-lead'), W.lead);
  setText(allow, W.allow);
  setText(again, W.again);
  host.append(root);
  const b = bridge();

  const paint = (st: State | null): void => {
    if (!st) {
      setText(said, b ? W.asking : W.outside);
      return;
    }
    const none = st.answered && !st.agents.length ? W.none : '';
    setText(said, !st.installed ? W.missing : st.note || none);
    setHidden(steps, !st.installed || !st.steps.length);
    patchList(steps, st.steps, { key: (s) => s, create: () => document.createElement('li'), update: (node, s) => setText(node, s) });
    setHidden(allow, !st.installed || st.permitted);
    patchList(list, st.agents, {
      key: (a) => a.id,
      create: (a) => {
        const go = el<HTMLButtonElement>('<button class="ui-btn" type="button"></button>');
        go.addEventListener('click', () => {
          if (b) void ask((token) => b.termuxStart(token, a.id), 20000).then((ok) => setText(said, fill(ok ? W.opened : W.notOpened, { name: a.label })));
        });
        return go;
      },
      update: (node, a) => setText(node, fill(W.start, { name: a.label })),
    });
  };

  const probe = (): void => {
    paint(null);
    if (!b) return;
    void ask((token) => b.termuxProbe(token), 20000).then((text) => {
      try {
        paint(JSON.parse(text) as State);
      } catch {
        paint({ installed: true, permitted: true, answered: false, agents: [], steps: [], note: W.noAnswer });
      }
    });
  };
  allow.addEventListener('click', () => {
    if (b) void ask((token) => b.termuxAllow(token)).then(probe);
  });
  again.addEventListener('click', probe);
  probe();
}
