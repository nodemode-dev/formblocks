import { api, type LibraryStatus } from '../io/api';
import { library, type Progress } from '../io/library';
import { el, q, setAttr, setDisabled, setHidden, setText } from './dom';
import { noticeError } from './notice';
import { S, fill } from './strings';

const T = S.library;

export function stageText(p: Progress): string {
  const word = S.status.stages[p.stage] ?? S.status.working;
  if (!p.total) return word;
  return `${word} ${Math.floor((p.done / p.total) * 100)}%`;
}

/** The consent, fetch and progress for Preferences, hidden until a check finds a newer library. */
export function newerLibrary(): { node: HTMLElement; offer: (on: boolean) => void } {
  const node = el(`<div class="ui-pref-newer" hidden>
<dl class="ui-card-facts"><dt>${T.from}</dt><dd class="ui-library-address"></dd><dt>${T.size}</dt><dd class="ui-library-size"></dd><dt>${T.licence}</dt><dd class="ui-library-licence"></dd></dl>
<p class="ui-card-consent"></p>
<div class="ui-card-row">
  <button class="ui-btn ui-btn-primary ui-library-fetch" type="button">${T.fetch}</button>
  <span class="ui-library-progress" data-on="false"><span class="ui-library-stage"></span><span class="ui-status-progress-bar"><span class="ui-status-progress-fill"></span></span></span>
  <button class="ui-btn ui-library-cancel" type="button" hidden>${S.cancel}</button>
</div>
<p class="ui-note ui-library-error" role="alert"></p>
</div>`);
  const fetchBtn = q<HTMLButtonElement>(node, '.ui-library-fetch');
  const cancel = q<HTMLButtonElement>(node, '.ui-library-cancel');
  let offered = false;
  let started = false;

  const paint = (s: LibraryStatus | null, p: Progress | null): void => {
    if (offered && started && s && !s.fetch.running && s.fetch.outcome === 'done') offered = false;
    setHidden(node, !offered || !s);
    if (!offered || !s) return;
    setText(q(node, '.ui-library-address'), s.card.address);
    setText(q(node, '.ui-library-size'), s.card.size_text);
    setText(q(node, '.ui-library-licence'), s.card.licence);
    setText(q(node, '.ui-card-consent'), s.card.consent);
    const running = s.fetch.running;
    setDisabled(fetchBtn, running);
    setHidden(cancel, !running);
    setAttr(q(node, '.ui-library-progress'), 'data-on', String(running));
    if (running && p) {
      setText(q(node, '.ui-library-stage'), stageText(p));
      q(node, '.ui-status-progress-fill').style.transform = `scaleX(${p.total ? Math.min(1, p.done / p.total) : 0.08})`;
    }
    setText(q(node, '.ui-library-error'), !running && s.fetch.error ? fill(T.failed, { why: s.fetch.error }) : '');
  };

  fetchBtn.addEventListener('click', () => {
    const s = library.status;
    if (!s) return;
    setDisabled(fetchBtn, true);
    void api.libraryFetch(s.card.address, s.card.licence).then(() => { started = true; return library.refresh(); }, (err: unknown) => { noticeError(err); setDisabled(fetchBtn, false); });
  });
  cancel.addEventListener('click', () => { void api.libraryCancel().then(() => library.refresh(), noticeError); });
  library.onChange(paint);
  return {
    node,
    offer: (on) => {
      offered = on;
      started = false;
      if (on) void library.refresh();
      else paint(library.status, library.running);
    },
  };
}
