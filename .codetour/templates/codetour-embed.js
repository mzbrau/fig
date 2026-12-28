/*
 * CodeTour embed bridge. Load this script on the page that holds the iframe:
 *   <iframe data-codetour src="/codetour-viewer/index.html"></iframe>
 *   <script src="/codetour-viewer/codetour-embed.js"></script>
 * It mirrors the viewer's location in the page URL and passes on the page theme.
 */
(function () {
  if (window.__codetourEmbed) return;
  window.__codetourEmbed = true;

  var KEYS = ['app', 'view', 'feature', 'sel', 'file'];

  function frames() {
    return Array.prototype.slice.call(document.querySelectorAll('iframe[data-codetour]'));
  }

  function theme() {
    var html = document.documentElement;
    var named = html.getAttribute('data-theme') || html.getAttribute('data-bs-theme');
    if (named === 'dark' || named === 'light') return named;
    if (html.classList.contains('dark')) return 'dark';
    if (html.classList.contains('light')) return 'light';
    var scheme = document.body && document.body.getAttribute('data-md-color-scheme');
    if (scheme) return scheme === 'slate' ? 'dark' : 'light';
    return null;
  }

  function sendTheme(frame) {
    var value = theme();
    if (value && frame.contentWindow) {
      frame.contentWindow.postMessage({ type: 'codetour:theme', theme: value }, location.origin);
    }
  }

  function prepare(frame) {
    if (frame.__codetour) return;
    frame.__codetour = true;
    var page = new URLSearchParams(location.search);
    var src = new URL(frame.getAttribute('src'), location.href);
    var changed = false;
    KEYS.forEach(function (key) {
      if (page.has(key) && !src.searchParams.has(key)) {
        src.searchParams.set(key, page.get(key));
        changed = true;
      }
    });
    if (changed) frame.setAttribute('src', src.href);
    // The viewer may have announced itself before this script loaded.
    frame.addEventListener('load', function () {
      sendTheme(frame);
    });
    sendTheme(frame);
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== location.origin || !event.data) return;
    var frame = frames().filter(function (f) {
      return f.contentWindow === event.source;
    })[0];
    if (!frame) return;
    if (event.data.type === 'codetour:ready') sendTheme(frame);
    if (event.data.type === 'codetour:location') {
      var inner = new URLSearchParams(event.data.search);
      var url = new URL(location.href);
      KEYS.forEach(function (key) {
        if (inner.has(key)) url.searchParams.set(key, inner.get(key));
        else url.searchParams.delete(key);
      });
      if (url.href !== location.href) history.replaceState(history.state, '', url.href);
    }
  });

  function scan() {
    frames().forEach(prepare);
  }

  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  var themes = new MutationObserver(function () {
    frames().forEach(sendTheme);
  });
  themes.observe(document.documentElement, { attributes: true });
  if (document.body) themes.observe(document.body, { attributes: true });
  scan();
})();
