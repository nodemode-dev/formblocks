(function (shell) {
  if (window.top !== window || window.location.origin !== shell.origin) return;

  window.__FORMBLOCKS_TOKEN = shell.token;
  window.__FORM_PLATFORM__ = Object.freeze(shell.platform);

  document.addEventListener('DOMContentLoaded', function () {
    var view = document.querySelector('meta[name="viewport"]');
    if (view) view.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no';
    var style = document.createElement('style');
    style.textContent = 'html{-webkit-text-size-adjust:100%;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}';
    document.head.appendChild(style);
  });

  var store, session;
  try { store = window.localStorage; session = window.sessionStorage; } catch (e) { return; }
  if (!store || !session) return;
  var MARK = 'formblocks.ios.restored';
  try {
    if (session.getItem(MARK) !== shell.origin) {
      Object.keys(shell.saved).forEach(function (key) { store.setItem(key, shell.saved[key]); });
      session.setItem(MARK, shell.origin);
    }
  } catch (e) { void e; }

  var proto = Storage.prototype, put = proto.setItem, drop = proto.removeItem, empty = proto.clear, timer = 0;
  var save = function () {
    var all = {};
    timer = 0;
    for (var i = 0; i < store.length; i++) {
      var key = store.key(i);
      if (key !== null) all[key] = store.getItem(key);
    }
    window.webkit.messageHandlers.formblocks.postMessage({ method: 'storeSave', entries: all });
  };
  var later = function (which) { if (which === store && !timer) timer = setTimeout(save, 250); };
  var now = function () { if (timer) { clearTimeout(timer); save(); } };
  proto.setItem = function (key, value) { put.call(this, key, value); later(this); };
  proto.removeItem = function (key) { drop.call(this, key); later(this); };
  proto.clear = function () { empty.call(this); later(this); };
  window.addEventListener('pagehide', now);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') now(); });
})
