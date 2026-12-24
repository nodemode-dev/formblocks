import '../styles/mobile-notice.css';
import { mobile } from './android';
import { el, q, setText } from './dom';
import { onNotice } from './notice';
import { onShellMounted } from './shell';

const SHOW_MS = 4500;

/** The status bar has no room for a sentence on a phone or tablet, so what it says is also shown over the 3D view. */
onShellMounted(({ hosts }) => {
  if (!mobile()) return;
  const root = el('<div class="ui-mobile-notice" aria-hidden="true" data-on="false"><span></span></div>');
  const text = q(root, 'span');
  let timer = 0;
  const hide = (): void => { root.dataset.on = 'false'; };
  hosts.viewport.append(root);
  onNotice((n) => {
    if (n.over || n.action) return;
    window.clearTimeout(timer);
    setText(text, n.text);
    root.dataset.tone = n.tone;
    root.dataset.on = 'true';
    timer = window.setTimeout(hide, SHOW_MS + n.text.length * 25);
  });
});
