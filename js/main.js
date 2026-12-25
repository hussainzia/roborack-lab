(function () {
  'use strict';
  var VIEWS = ['lab', 'addressing', 'rack', 'cabling', 'inspect', 'guide', 'about'];
  window.showView = function (v, keepHash) {
    if (VIEWS.indexOf(v) < 0) v = 'lab';
    VIEWS.forEach(function (x) { document.getElementById('view-' + x).hidden = x !== v; });
    document.querySelectorAll('nav [data-view]').forEach(function (b) { if (b.dataset.view === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (!keepHash) { try { history.replaceState(null, '', '#' + v); } catch (e) { /* some previews block this */ } window.scrollTo(0, 0); }
  };
  window.copyText = function (text, out) {
    function done(ok) { out.textContent = ok ? 'Copied.' : 'Copying is blocked here. Select the text and copy it yourself.'; }
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); }); else done(false);
  };
  window.Lab.init(); window.Addressing.init(); window.Rack.init(); window.Links.init(); window.Guide.init(); window.Inspector.init();
  document.querySelector('nav').onclick = function (e) { if (e.target.dataset.view) window.showView(e.target.dataset.view); };
  /* Any button outside the menu can open a view: data-open="lab", with an optional data-case or data-to. */
  document.querySelector('main').addEventListener('click', function (e) {
    var d = e.target.dataset; if (!d.open) return;
    window.showView(d.open); if (d.openCase) window.Lab.open(d.openCase);
    if (d.to) document.querySelector(d.to).scrollIntoView();
  });
  window.addEventListener('hashchange', function () { window.showView(location.hash.slice(1), true); });
  window.showView(location.hash.slice(1), true);
})();
