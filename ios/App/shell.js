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
})
