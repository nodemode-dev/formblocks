import { api, type LibraryStatus } from '../io/api';
import { askFolder, inDesktop } from '../io/dialog';
import { library, type Progress } from '../io/library';
import { el, q, setAttr, setDisabled, setHidden, setText } from './dom';
import { icon } from './icons';
import { notice, noticeError } from './notice';
import { onShellMounted } from './shell';
import { S, fill } from './strings';

const T = S.library;

const CARD = `<section class="ui-card ui-library-card" role="region" aria-labelledby="ui-library-title" hidden>
<h2 class="ui-card-title" id="ui-library-title">${T.title}</h2>
<p class="ui-card-lead">${T.lead}</p>
<div class="ui-card-part">
<h3 class="ui-card-head">${icon('folder')}<span>${T.findHead}</span></h3>
<p class="ui-note">${T.findNote}</p>
<div class="ui-card-row"><input class="ui-input ui-library-path" type="text" spellcheck="false" autocomplete="off" placeholder="${T.findPlaceholder}" aria-label="${T.findHead}"><button class="ui-btn ui-library-browse" type="button">${T.browse}</button><button class="ui-btn ui-library-use" type="button">${T.use}</button></div>
</div>
<div class="ui-card-part">
<h3 class="ui-card-head">${icon('download')}<span>${T.fetchHead}</span></h3>
<dl class="ui-card-facts"><dt>${T.from}</dt><dd class="ui-library-address"></dd><dt>${T.size}</dt><dd><span class="ui-library-size"></span> <button class="ui-link ui-library-ask" type="button">${T.askSize}</button></dd><dt>${T.licence}</dt><dd class="ui-library-licence"></dd></dl>
<p class="ui-card-consent"></p>
<div class="ui-card-row ui-library-actions">
  <button class="ui-btn ui-btn-primary ui-library-fetch" type="button">${T.fetch}</button>
  <span class="ui-library-progress" data-on="false"><span class="ui-library-stage"></span><span class="ui-status-progress-bar"><span class="ui-status-progress-fill"></span></span></span>
  <button class="ui-btn ui-library-cancel" type="button" hidden>${S.cancel}</button>
</div>
<p class="ui-note ui-library-error" role="alert"></p>
<p class="ui-note ui-card-attribution"></p>
</div>
</section>`;

function stageText(p: Progress): string {
  const word = S.status.stages[p.stage] ?? S.status.working;
  if (!p.total) return word;
  return `${word} ${Math.floor((p.done / p.total) * 100)}%`;
}

/** The consent, fetch and progress for Preferences, hidden until a check finds a newer library. */
export function newerLibrary(): { node: HTMLElement; offer: (on: boolean) => void } {
  const node = el(`<div hidden>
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

onShellMounted(({ hosts }) => {
  const card = el(CARD);
  hosts.hud.append(card);
  const path = q<HTMLInputElement>(card, '.ui-library-path');
  const use = q<HTMLButtonElement>(card, '.ui-library-use');
  const browse = q<HTMLButtonElement>(card, '.ui-library-browse');
  const address = q(card, '.ui-library-address');
  const size = q(card, '.ui-library-size');
  const ask = q<HTMLButtonElement>(card, '.ui-library-ask');
  const licence = q(card, '.ui-library-licence');
  const consent = q(card, '.ui-card-consent');
  const fetchBtn = q<HTMLButtonElement>(card, '.ui-library-fetch');
  const cancel = q<HTMLButtonElement>(card, '.ui-library-cancel');
  const progress = q(card, '.ui-library-progress');
  const stage = q(card, '.ui-library-stage');
  const fill_ = q(card, '.ui-status-progress-fill');
  const error = q(card, '.ui-library-error');
  const attribution = q(card, '.ui-card-attribution');
  let status: LibraryStatus | null = null;

  const paint = (s: LibraryStatus | null, p: Progress | null): void => {
    status = s;
    setHidden(card, !s || s.found);
    if (!s) return;
    setText(address, s.card.address);
    setText(size, s.card.size_text);
    setHidden(ask, s.card.size !== null);
    setText(licence, s.card.licence);
    setText(consent, s.card.consent);
    setText(attribution, s.card.attribution);
    const running = !!p || s.fetch.running;
    setDisabled(fetchBtn, running);
    setHidden(cancel, !running);
    setAttr(progress, 'data-on', String(running));
    if (p) {
      setText(stage, stageText(p));
      fill_.style.transform = `scaleX(${p.total ? Math.min(1, p.done / p.total) : 0.08})`;
    }
    const failed = !running && s.fetch.error ? fill(T.failed, { why: s.fetch.error }) : '';
    setText(error, failed);
  };

  use.addEventListener('click', () => {
    const folder = path.value.trim();
    if (!folder) { path.focus(); return; }
    void api.libraryUse(folder).then(() => { notice(T.found, 'ok'); void library.refresh(); }, noticeError);
  });
  path.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') use.click(); });
  browse.hidden = !inDesktop();
  browse.addEventListener('click', () => {
    void askFolder(T.findHead).then((a) => {
      if (a.kind === 'path') { path.value = a.path; use.click(); }
      else if (a.kind === 'unavailable') path.focus();
    });
  });
  ask.addEventListener('click', () => { void library.refresh(true); });
  fetchBtn.addEventListener('click', () => {
    const s = status;
    if (!s) return;
    setDisabled(fetchBtn, true);
    void api.libraryFetch(s.card.address, s.card.licence).then(() => library.refresh(), (err: unknown) => { noticeError(err); setDisabled(fetchBtn, false); });
  });
  cancel.addEventListener('click', () => { void api.libraryCancel().then(() => library.refresh(), noticeError); });
  library.onChange(paint);
  paint(library.status, library.running);
});
