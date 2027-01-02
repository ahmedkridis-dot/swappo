/* ============================================
   Swappo ⇄ Swappo Studio
   Puts the "Market | Studio" switch in the header (wide screens) and at the
   start of the category bar (phones, where the header row is full), and plays
   the change of colour when going from one universe to the other.
   Needs css/swappo-studio.css.
   ============================================ */
(function () {
  'use strict';
  var root = document.documentElement;
  var inStudio = root.classList.contains('studio');

  // ?tone=orange or ?tone=violet: compare the two colours while the choice is open.
  try {
    var tone = new URLSearchParams(location.search).get('tone') || sessionStorage.getItem('studio-tone');
    if (tone) { sessionStorage.setItem('studio-tone', tone); root.classList.toggle('studio-orange', tone === 'orange'); }
  } catch (e) { /* private mode */ }

  function build(place) {
    var el = document.createElement('div');
    el.className = 'studio-switch studio-switch--' + place;
    el.innerHTML =
      '<a href="/" data-universe="market"' + (inStudio ? '' : ' aria-current="true"') + ' data-i18n="tab_market">Market</a>' +
      '<a href="/pages/studio.html" data-universe="studio"' + (inStudio ? ' aria-current="true"' : '') + '>Studio</a>';
    return el;
  }

  function mount() {
    var logo = document.querySelector('.navbar-inner > .site-logo');
    if (logo && !document.querySelector('.studio-switch--nav')) logo.after(build('nav'));
    var bar = document.querySelector('.mega-menu-bar__inner, .studio-bar-inner');
    if (bar && !document.querySelector('.studio-switch--bar')) bar.prepend(build('bar'));
    if (!bar) root.classList.add('studio-nobar');
    if (typeof applyTranslations === 'function') applyTranslations();
  }

  function play(e, toStudio, href) {
    var r = e.target.getBoundingClientRect();
    var el = document.createElement('div');
    el.className = 'studio-iris' + (toStudio ? ' to-studio' : '');
    el.setAttribute('aria-hidden', 'true');
    el.textContent = toStudio ? 'Swappo Studio' : 'Swappo';
    el.style.setProperty('--x', (r.left + r.width / 2) + 'px');
    el.style.setProperty('--y', (r.top + r.height / 2) + 'px');
    document.body.appendChild(el);
    el.getBoundingClientRect();
    el.classList.add('go');
    setTimeout(function () { location.href = href; }, 520);
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-universe]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var toStudio = a.getAttribute('data-universe') === 'studio';
    if (toStudio === inStudio) return;                       // already there: a normal link
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    if (!document.querySelector('.studio-iris')) play(e, toStudio, a.href);
  });
  // Back button: the page may come back from memory with the colour still on.
  window.addEventListener('pageshow', function () {
    document.querySelectorAll('.studio-iris').forEach(function (el) { el.remove(); });
  });

  // The category bar is written by an inline DOMContentLoaded handler.
  if (document.readyState === 'complete') mount();
  else document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 0); });
})();
