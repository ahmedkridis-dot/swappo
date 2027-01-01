/* ============================================
   Swappo Studio — film list, poster, order screens, film page.

   TEST VERSION: the order is not sent anywhere. What the parent types stays
   in this page's memory (no database, no localStorage) and nothing is charged.
   Before opening sales: real price, payment, consent for the photos.
   ============================================ */
(function () {
  'use strict';

  var PRICE = 249;            // AED, trial price — not decided yet

  function art(sky, body) {
    return '<svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="200" height="150" fill="' + sky + '"/>' + body + '</svg>';
  }
  // Only "lanterns" has real images; the others are temporary drawings.
  var FILMS = [
    { id: 'lanterns', ready: true, art: '<img src="/assets/studio/lanterns.webp" alt="" width="1100" height="623">' },
    { id: 'falcon', art: art('#f7a04b', '<circle cx="150" cy="44" r="22" fill="#ffe08a"/><path d="M0 105Q60 70 120 100T200 88V150H0Z" fill="#d9692f"/><path d="M0 130Q70 98 200 128V150H0Z" fill="#a8431f"/><path d="M30 40Q66 34 88 62Q112 30 156 26Q128 48 110 76L116 98L96 88L78 96L84 76Q62 52 30 40Z" fill="#4a2418"/><path d="M88 62L98 52L108 60L98 90Z" fill="#f6dfb8"/><path d="M95 53l3-9 5 8z" fill="#4a2418"/>') },
    { id: 'pearl', art: art('#1ba3b8', '<path d="M30 0H80L50 150H-10ZM120 0H150L170 150H110Z" fill="#4fc1cc"/><path d="M0 128Q60 108 110 126T200 118V150H0Z" fill="#e8c27a"/><path d="M100 92L40 66Q36 44 54 38Q60 18 80 22Q100 6 120 22Q140 18 146 38Q164 44 160 66Z" fill="#f5899b"/><path d="M100 92L54 40M100 92L79 24M100 92V16M100 92L121 24M100 92L146 40" stroke="#d65c76" stroke-width="3"/><path d="M40 92Q100 78 160 92Q150 128 100 130Q50 128 40 92Z" fill="#d65c76"/><path d="M50 93Q100 82 150 93Q100 108 50 93Z" fill="#ffd9dc"/><circle cx="100" cy="84" r="13" fill="#fff"/><circle cx="96" cy="80" r="4" fill="#d8f1f5"/>') },
    { id: 'moon', art: art('#3a2a78', '<circle cx="160" cy="36" r="46" fill="#f4e6b8"/><circle cx="146" cy="30" r="9" fill="#d9c68c"/><circle cx="170" cy="54" r="6" fill="#d9c68c"/><path d="M0 140Q80 110 200 138V150H0Z" fill="#22164f"/><g transform="rotate(24 86 84)"><path d="M72 112L58 128V98ZM100 112L114 128V98Z" fill="#e8392b"/><path d="M86 24Q106 50 100 112H72Q66 50 86 24Z" fill="#fff"/><path d="M86 24Q96 36 99 54H73Q76 36 86 24Z" fill="#e8392b"/><circle cx="86" cy="72" r="9" fill="#35b4d6"/><path d="M76 114H96L86 142Z" fill="#ffc22e"/></g>') },
    { id: 'match', art: art('#2468c9', '<path d="M0 30H200V80H0Z" fill="#184a96"/><path d="M0 80H200V150H0Z" fill="#35a860"/><path d="M0 104H200V126H0Z" fill="#2c9453"/><path d="M40 92V34H160V92" fill="none" stroke="#fff" stroke-width="5"/><path d="M60 34V88M80 34V88M100 34V88M120 34V88M140 34V88M40 52H160M40 70H160" stroke="#9dc0ee"/><circle cx="92" cy="106" r="25" fill="#fff"/><path d="M92 95l11 8-4 13H85l-4-13z" fill="#222"/><path d="M92 81v14M103 103l13-4M99 116l8 11M85 116l-8 11M81 103l-13-4" stroke="#222" stroke-width="3"/>') },
    { id: 'birthday', art: art('#f2719a', '<path d="M0 0L30 24L60 0L90 24L120 0L150 24L180 0L200 16V0Z" fill="#6b3a94"/><path d="M0 128H200V150H0Z" fill="#b93d6c"/><path d="M44 92H156V134H44Z" fill="#fff3d6"/><path d="M66 60H134V94H66Z" fill="#8a4bb0"/><path d="M44 92H156V104Q146 116 137 104Q128 116 119 104Q109 116 100 104Q90 116 81 104Q72 116 63 104Q54 116 44 104Z" fill="#e8392b"/><path d="M82 40V60M100 36V60M118 40V60" stroke="#fff" stroke-width="5"/><circle cx="82" cy="34" r="5" fill="#ffe08a"/><circle cx="100" cy="30" r="5" fill="#ffe08a"/><circle cx="118" cy="34" r="5" fill="#ffe08a"/>') }
  ];

  var $ = function (id) { return document.getElementById(id); };
  function tr(key) { return typeof t === 'function' ? t(key) : key; }
  function demoKid() { return tr('studio_demo_kid'); }   // imaginary child of the demo film
  function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function fill(key, vars) { return tr(key).replace(/\{(\w+)\}/g, function (_, k) { return vars[k]; }); }
  function film(id) { return FILMS.filter(function (f) { return f.id === id; })[0]; }
  // Isolated so that a Latin name inside Arabic or Urdu keeps its order.
  function title(f, kid) { return fill('studio_film_' + f.id, { name: '<bdi>' + esc(kid) + '</bdi>' }); }

  function qr() {
    if (typeof qrcode !== 'function') return '';
    var q = qrcode(0, 'M');
    q.addData(location.origin + '/f/demo');
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }
  function poster(f, kid) {
    return '<span class="st-poster"><span class="st-poster-art">' + f.art + '</span><span class="st-poster-foot"><span><strong>' + title(f, kid) + '</strong><small>' +
      fill('studio_starring', { name: '<bdi>' + esc(kid) + '</bdi>' }) + '</small></span><span class="st-qr">' + qr() + '</span></span></span>';
  }
  function cardInner(f, kid) {
    return '<span class="product-img">' + f.art + '<span class="st-tag' + (f.ready ? ' st-tag--ready' : '') + '">' + esc(tr(f.ready ? 'studio_trailer_ready' : 'studio_in_prep')) + '</span></span>' +
      '<span class="st-film-body"><h3>' + title(f, kid) + '</h3><p>' + esc(tr('studio_film_' + f.id + '_d')) + '</p></span>';
  }

  // ── Landing + film page ──
  function renderStatic() {
    var list = $('st-films');
    if (list) list.innerHTML = FILMS.filter(function (f) { return !list.hasAttribute('data-others') || !f.ready; }).map(function (f) {
      return '<a class="product-card" href="/pages/studio-order.html?film=' + f.id + '">' + cardInner(f, demoKid()) + '</a>';
    }).join('');
    var p = $('st-poster');
    if (p) p.innerHTML = poster(FILMS[0], demoKid());
    var h = $('st-film-title');
    if (h) h.innerHTML = title(FILMS[0], demoKid());
    document.querySelectorAll('[data-price]').forEach(function (el) { el.textContent = PRICE; });
    document.querySelectorAll('[data-starring]').forEach(function (el) { el.innerHTML = fill('studio_starring', { name: '<bdi>' + demoKid() + '</bdi>' }); });
  }

  // ── Order ──
  var order = { films: [], kid: '', age: '', tel: '', frame: true };
  var STEPS = ['film', 'child', 'receive', 'done'];
  function stepNow() { var s = location.hash.slice(1); return STEPS.indexOf(s) === -1 ? 'film' : s; }
  function allowed(step) {
    if (step !== 'film' && !order.films.length) return 'film';
    if ((step === 'receive' || step === 'done') && !(order.kid && order.age && order.tel)) return 'child';
    return step;
  }
  function renderOrder() {
    if (!$('st-order')) return;
    var step = allowed(stepNow()), n = STEPS.indexOf(step), count = order.films.length;
    if (step !== stepNow()) history.replaceState(null, '', location.pathname + location.search + '#' + step);
    STEPS.forEach(function (s) { $('st-step-' + s).hidden = s !== step; });
    $('st-top').hidden = step === 'done';
    $('st-progress').style.width = Math.min(100, (n + 1) * 33.34) + '%';
    $('st-progress-box').setAttribute('aria-label', fill('studio_step', { n: Math.min(3, n + 1) }));
    document.querySelector('.st-dock').hidden = step === 'done';

    $('st-pick').innerHTML = FILMS.map(function (f) {
      return '<button type="button" class="product-card" data-film="' + f.id + '" aria-pressed="' + (order.films.indexOf(f.id) !== -1) + '">' + cardInner(f, order.kid || demoKid()) + '</button>';
    }).join('');

    var go = $('st-go');
    go.disabled = step === 'film' && !count;
    go.textContent = tr(step === 'film' ? (count ? 'studio_continue' : 'studio_pick_one') : step === 'child' ? 'studio_continue' : 'studio_finish_test');

    if (step === 'receive') {
      $('st-sum').innerHTML = order.films.map(function (id) {
        return '<div class="st-sum-row"><span>' + title(film(id), order.kid) + '</span><span>' + PRICE + ' AED</span></div>';
      }).join('') +
        (order.frame ? '<div class="st-sum-row"><span>' + esc(tr('studio_frame_line')) + (count > 1 ? ' × ' + count : '') + '</span><span>' + esc(tr('studio_price_tbd')) + '</span></div>' : '') +
        '<div class="st-sum-row"><span>' + esc(tr(order.frame ? 'studio_total_wo_frame' : 'studio_total')) + '</span><span>' + (PRICE * count) + ' AED</span></div>';
    }
    if (step === 'done') {
      $('st-done-title').innerHTML = fill('studio_done_title', { name: '<bdi>' + esc(order.kid) + '</bdi>' });
      $('st-done-frame').hidden = !order.frame;
      $('st-done-poster').innerHTML = poster(film(order.films[0]), order.kid);
    }
  }
  function err(id, key) { $(id).textContent = key ? tr(key) : ''; }
  function checkChild() {
    order.kid = $('st-kid').value.trim();
    var a = document.querySelector('input[name="age"]:checked');
    order.age = a ? a.value : '';
    var digits = $('st-tel').value.replace(/\D/g, '');
    order.tel = digits.length >= 9 && digits.length <= 15 ? digits : '';
    err('st-e-kid', order.kid ? '' : 'studio_err_name');
    err('st-e-age', order.age ? '' : 'studio_err_age');
    err('st-e-tel', order.tel ? '' : 'studio_err_tel');
    var bad = !order.kid ? $('st-kid') : !order.age ? document.querySelector('input[name="age"]') : !order.tel ? $('st-tel') : null;
    if (bad) bad.focus();
    return !bad;
  }
  function next() {
    var step = stepNow();
    if (step === 'film' && order.films.length) location.hash = 'child';
    else if (step === 'child' && checkChild()) location.hash = 'receive';
    else if (step === 'receive') location.hash = 'done';
  }
  function wireOrder() {
    if (!$('st-order')) return;
    var q = new URLSearchParams(location.search);
    if (film(q.get('film'))) order.films = [q.get('film')];
    if (q.get('format') === 'qr') { order.frame = false; document.querySelector('input[name="format"][value="qr"]').checked = true; }
    $('st-pick').addEventListener('click', function (e) {
      var b = e.target.closest('[data-film]');
      if (!b) return;
      var id = b.getAttribute('data-film'), i = order.films.indexOf(id);
      if (i === -1) order.films.push(id); else order.films.splice(i, 1);
      renderOrder();
      document.querySelector('[data-film="' + id + '"]').focus({ preventScroll: true });
    });
    document.querySelectorAll('input[name="format"]').forEach(function (r) {
      r.addEventListener('change', function () { order.frame = r.value === 'frame'; renderOrder(); });
    });
    $('st-go').addEventListener('click', next);
    $('st-child-form').addEventListener('submit', function (e) { e.preventDefault(); next(); });
    $('st-kid').addEventListener('input', function () { err('st-e-kid', ''); });
    $('st-tel').addEventListener('input', function () { err('st-e-tel', ''); });
    document.querySelector('.st-ages').addEventListener('change', function () { err('st-e-age', ''); });
    $('st-back').addEventListener('click', function () {
      var s = stepNow();
      if (s === 'film') location.href = '/pages/studio.html';
      else location.hash = s === 'child' ? 'film' : 'child';
    });
    window.addEventListener('hashchange', function () { renderOrder(); scrollTo(0, 0); });
  }

  // ── Film page: send it to the TV ──
  function wireFilm() {
    var v = $('st-film'), b = $('st-tv-btn');
    if (!v || !b) return;
    function help() { $('st-tv-help').hidden = false; b.setAttribute('aria-expanded', 'true'); }
    b.addEventListener('click', function () {
      // iPhone / Mac: AirPlay list. Chrome: Chromecast list. Anything else: how to do it by hand.
      if (typeof v.webkitShowPlaybackTargetPicker === 'function') { v.webkitShowPlaybackTargetPicker(); help(); }
      else if (v.remote && v.remote.prompt) v.remote.prompt().catch(help);
      else help();
    });
  }

  function render() { renderStatic(); renderOrder(); }
  function renderInLanguage() {
    render();
    if (typeof loadLanguage === 'function') loadLanguage(getCurrentLang()).then(render, function () {});
  }
  wireOrder();
  wireFilm();
  renderInLanguage();
  document.addEventListener('languageChanged', renderInLanguage);
})();
