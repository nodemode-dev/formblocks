import '../styles/mobile-notice.css';
import { mobile } from './android';
import { el, q, setAttr, setHidden, setText } from './dom';
import { showsNow } from './my-panels/shows';
import { onNotice } from './notice';
import { onShellMounted } from './shell';

const SHOW_MS = 4500;

/** The status bar has no room for a sentence on a phone or tablet, and a person can hide it, so what it says is then shown over the view. */
onShellMounted(({ hosts }) => {
  const root = el('<div class="ui-mobile-notice" aria-hidden="true" data-on="false"><span></span><button class="ui-btn" type="button" hidden></button></div>');
  const text = q(root, 'span');
  const act = q<HTMLButtonElement>(root, 'button');
  let timer = 0;
  let run: (() => void) | null = null;
  const hide = (): void => { root.dataset.on = 'false'; };
  if (mobile()) hosts.viewport.append(root);
  else hosts.root.append(root);
  act.addEventListener('click', () => { hide(); run?.(); });
  onNotice((n) => {
    const barHidden = !showsNow('status');
    if (n.over || (!barHidden && (n.action || !mobile()))) return;
    window.clearTimeout(timer);
    setAttr(root, 'aria-hidden', String(!barHidden));
    if (barHidden) setAttr(root, 'role', 'status');
    run = n.action?.run ?? null;
    setText(act, n.action?.label ?? '');
    setHidden(act, !n.action);
    setText(text, n.text);
    root.dataset.tone = n.tone;
    root.dataset.on = 'true';
    timer = window.setTimeout(hide, SHOW_MS + n.text.length * 25);
  });
});
