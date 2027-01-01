/* ============================================
   Swappo Studio — film list, poster, order screens, film page.
   Films, lengths and prices: js/studio-catalog.js. Server: js/studio-api.js.
   What the parent types stays in this page's memory until the payment.
   ============================================ */
(function () {
  'use strict';

  var C = window.STUDIO_CATALOG, API = window.StudioAPI;

  function art(sky, body) {
    return '<svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="200" height="150" fill="' + sky + '"/>' + body + '</svg>';
  }
  // Temporary drawings, shown until the film has a "poster" in the catalogue.
  var DRAWINGS = {
    key: art('#2a1b55', '<path d="M0 118L70 84H130L200 118V150H0Z" fill="#3d2a78"/><path d="M8 118V44a16 16 0 0132 0V104ZM160 104V44a16 16 0 0132 0V118Z" fill="#7a4bc2"/><path d="M50 99V52a11 11 0 0122 0V88ZM128 88V52a11 11 0 0122 0V99Z" fill="#4f8fd0"/><path d="M82 84V46a18 18 0 0136 0V84Z" fill="#ffd27a"/><path d="M88 84V48a12 12 0 0124 0V84Z" fill="#fff3cf"/><g fill="#f2a63b"><path d="M97 104h6v34h-6z"/><path d="M103 126h11v5h-11zM103 134h8v4h-8z"/></g><circle cx="100" cy="98" r="10" fill="none" stroke="#f2a63b" stroke-width="6"/>'),
    guardian: art('#141c44', '<circle cx="152" cy="34" r="17" fill="#f6e7b4"/><path d="M0 150V92h22V74h24v30h16V82h26v68ZM118 150V88h22v14h16V70h24v24h20v56Z" fill="#26306b"/><path d="M8 100h6v8H8zM30 84h6v8h-6zM70 92h6v8h-6zM126 98h6v8h-6zM164 80h6v8h-6zM186 104h6v8h-6z" fill="#ffc861"/><path d="M62 150q38-34 76 0Z" fill="#0d1230"/><path d="M92 74Q58 96 50 140Q78 122 100 130Q96 98 108 78Z" fill="#ff8a3c"/><path d="M92 74Q70 98 64 134Q84 124 100 130Z" fill="#ffb469"/><path d="M91 80q9-6 18 0l3 52H89Z" fill="#35407f"/><circle cx="100" cy="66" r="12" fill="#e9b48c"/><path d="M88 64a12 12 0 0124 0q-12-7-24 0Z" fill="#2b1a14"/>'),
    moon: art('#3a2a78', '<circle cx="160" cy="36" r="46" fill="#f4e6b8"/><circle cx="146" cy="30" r="9" fill="#d9c68c"/><circle cx="170" cy="54" r="6" fill="#d9c68c"/><path d="M0 140Q80 110 200 138V150H0Z" fill="#22164f"/><g transform="rotate(24 86 84)"><path d="M72 112L58 128V98ZM100 112L114 128V98Z" fill="#e8392b"/><path d="M86 24Q106 50 100 112H72Q66 50 86 24Z" fill="#fff"/><path d="M86 24Q96 36 99 54H73Q76 36 86 24Z" fill="#e8392b"/><circle cx="86" cy="72" r="9" fill="#35b4d6"/><path d="M76 114H96L86 142Z" fill="#ffc22e"/></g>'),
    dino: art('#8fd6d2', '<circle cx="42" cy="36" r="17" fill="#fff0b0"/><path d="M0 84Q40 74 84 84T200 78V112H0Z" fill="#2f9db0"/><path d="M98 84Q128 34 150 50T200 74V90H98Z" fill="#3c8a5a"/><path d="M0 108Q70 90 200 106V150H0Z" fill="#f0d49a"/><path d="M62 128q-6-34 20-38q4-24 24-22q18 2 14 16q-2 7-16 6q12 20 4 38Z" fill="#6cbf5c"/><path d="M62 128q-20 2-26-12q14 4 28-6Z" fill="#6cbf5c"/><path d="M78 128q0-22 14-26q12 10 10 26Z" fill="#b6e39a"/><circle cx="108" cy="76" r="3" fill="#1d3322"/><path d="M134 128q-4-30 14-32q18 2 14 32q-14 6-28 0Z" fill="#fff7e6"/><path d="M134 112l7-6 6 7 7-7 8 6v16q-14 6-28 0Z" fill="#f3e0bd"/>')
  };
  var FILMS = C.films.map(function (f) {
    return { id: f.id, season: f.season, art: f.poster ? '<img src="' + f.poster + '" alt="" loading="lazy">' : DRAWINGS[f.id] || art('#3B2178', '') };
  });
  var EXCERPT = FILMS[C.films.findIndex(function (f) { return f.excerpt; })] || FILMS[0];   // the film of the 10-second excerpt

  var $ = function (id) { return document.getElementById(id); };
  function tr(key) { return typeof t === 'function' ? t(key) : key; }
  function demoKid() { return tr('studio_demo_kid'); }   // imaginary child of the demo film
  function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function fill(key, vars) { return tr(key).replace(/\{(\w+)\}/g, function (_, k) { return vars[k]; }); }
  function minutes(l) { return fill(l.minutes > 10 ? 'studio_minutes_many' : 'studio_minutes', { n: l.minutes }); }   // Arabic changes the noun above ten
  function film(id) { return FILMS.filter(function (f) { return f.id === id; })[0]; }
  // Isolated so that a Latin name inside Arabic or Urdu keeps its order.
  function title(f, kid) { return fill('studio_film_' + f.id, { name: '<bdi>' + esc(kid) + '</bdi>' }); }

  // The address printed on posters: always the official site, except in the demo.
  function filmUrl(code) { return (!code || code === 'demo' ? location.origin : 'https://www.swappo.ae') + '/f/' + (code || 'demo'); }
  function qrOf(code) {
    var q = qrcode(0, 'M');
    q.addData(filmUrl(code));
    q.make();
    return q;
  }
  function qr(code) { return typeof qrcode === 'function' ? qrOf(code).createSvgTag({ cellSize: 4, margin: 0, scalable: true }) : ''; }
  function poster(f, kid, code) {
    return '<span class="st-poster"><span class="st-poster-art">' + f.art + '</span><span class="st-poster-foot"><span><strong>' + title(f, kid) + '</strong><small>' +
      fill('studio_starring', { name: '<bdi>' + esc(kid) + '</bdi>' }) + '</small></span><span class="st-qr">' + qr(code) + '</span></span></span>';
  }
  function cardInner(f, kid) {
    return '<span class="product-img">' + f.art + '<span class="st-tag' + (f.season ? ' st-tag--season' : '') + '">' + esc(tr(f.season ? 'studio_season_' + f.season : 'studio_in_prep')) + '</span></span>' +
      '<span class="st-film-body"><h3>' + title(f, kid) + '</h3><p>' + esc(tr('studio_film_' + f.id + '_d')) + '</p></span>';
  }

  // ── Landing + film page ──
  function renderStatic() {
    var list = $('st-films');
    if (list) list.innerHTML = FILMS.filter(function (f) { return !list.hasAttribute('data-others') || f !== EXCERPT; }).map(function (f) {
      return '<a class="product-card" href="/pages/studio-order.html?film=' + f.id + '">' + cardInner(f, demoKid()) + '</a>';
    }).join('');
    var p = $('st-poster');
    if (p) p.innerHTML = poster(EXCERPT, demoKid());
    var plans = $('st-lengths');
    if (plans) plans.innerHTML = C.lengths.map(function (l) {
      return '<div class="plan-card"><div class="plan-name">' + esc(tr('studio_len_' + l.id)) + '</div>' +
        '<div class="st-minutes">' + esc(minutes(l)) + '</div>' +
        '<div class="plan-price"><span>' + l.price + '</span> <span class="currency">AED</span>' + (C.pricesFinal ? '' : ' <small>' + esc(tr('studio_test_price')) + '</small>') + '</div>' +
        '<ul class="plan-features">' + ['studio_len_' + l.id + '_d', 'studio_f_whatsapp', 'studio_f_qr'].map(function (k) {
          return '<li><i class="fas fa-check" aria-hidden="true"></i> <span>' + esc(tr(k)) + '</span></li>';
        }).join('') + '</ul><a href="/pages/studio-order.html?length=' + l.id + '" class="plan-cta">' + esc(tr('studio_choose')) + '</a></div>';
    }).join('');
    document.querySelectorAll('[data-demo-only]').forEach(function (el) { el.hidden = !API.demo; });
    document.querySelectorAll('[data-frame-price]').forEach(function (el) { el.textContent = fill('studio_frame_add', { n: C.framePrice }); });
  }

  // ── Order ──
  var order = { films: [], length: C.lengths[0].id, kid: '', age: '', tel: '', frame: true }, busy = false;
  var STEPS = ['film', 'child', 'receive'];
  function stepNow() { var s = location.hash.slice(1); return STEPS.indexOf(s) === -1 ? 'film' : s; }
  function allowed(step) {
    if (step !== 'film' && !order.films.length) return 'film';
    if (step === 'receive' && !(order.kid && order.age && order.tel)) return 'child';
    return step;
  }
  function renderOrder() {
    if (!$('st-order')) return;
    var step = allowed(stepNow()), n = STEPS.indexOf(step), count = order.films.length;
    if (step !== stepNow()) history.replaceState(null, '', location.pathname + location.search + '#' + step);
    STEPS.forEach(function (s) { $('st-step-' + s).hidden = s !== step; });
    $('st-progress').style.width = (n + 1) * 33.34 + '%';
    $('st-progress-box').setAttribute('aria-label', fill('studio_step', { n: n + 1 }));

    $('st-pick').innerHTML = FILMS.map(function (f) {
      return '<button type="button" class="product-card" data-film="' + f.id + '" aria-pressed="' + (order.films.indexOf(f.id) !== -1) + '">' + cardInner(f, order.kid || demoKid()) + '</button>';
    }).join('');
    $('st-lengths-pick').innerHTML = C.lengths.map(function (l) {
      return '<label><input type="radio" name="length" value="' + l.id + '"' + (l.id === order.length ? ' checked' : '') + '><b class="st-len-n">' + l.minutes + '</b><span><b>' +
        esc(tr('studio_len_' + l.id)) + '</b><span>' + l.price + ' AED</span></span></label>';
    }).join('');

    var total = C.total(order), go = $('st-go');
    go.disabled = busy || (step === 'film' && !count);
    go.textContent = busy ? tr('studio_pay_wait') : step === 'film' && !count ? tr('studio_pick_one') : step !== 'receive' ? tr('studio_continue')
      : fill(API.demo ? 'studio_pay_test' : 'studio_pay', { n: total });

    if (step === 'receive') {
      var len = C.lengths.filter(function (l) { return l.id === order.length; })[0];
      $('st-sum').innerHTML = order.films.map(function (id) {
        return '<div class="st-sum-row"><span>' + title(film(id), order.kid) + ' · ' + esc(minutes(len)) + '</span><span>' + len.price + ' AED</span></div>';
      }).join('') +
        (order.frame ? '<div class="st-sum-row"><span>' + esc(tr('studio_frame_line')) + (count > 1 ? ' × ' + count : '') + '</span><span>' + C.framePrice * count + ' AED</span></div>' : '') +
        '<div class="st-sum-row"><span>' + esc(tr('studio_total')) + (C.pricesFinal ? '' : ' (' + esc(tr('studio_test_price')) + ')') + '</span><span>' + total + ' AED</span></div>';
    }
  }
  var REASONS = { closed: 'studio_x_closed', not_configured: 'studio_x_closed', price_changed: 'studio_x_price', too_many: 'studio_x_many' };
  function pay() {
    if (busy) return;
    busy = true; err('st-e-pay', ''); renderOrder();
    API.call('checkout', {
      films: order.films, length: order.length, frame: order.frame, kid: order.kid, age: Number(order.age), tel: order.tel,
      total: C.total(order), lang: typeof getCurrentLang === 'function' ? getCurrentLang() : 'en', origin: location.origin
    }).then(function (r) { location.href = r.url; }, function (e) {
      busy = false; renderOrder(); err('st-e-pay', REASONS[e.code] || 'studio_x_net');
    });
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
    else if (step === 'receive') pay();
  }
  function wireOrder() {
    if (!$('st-order')) return;
    var q = new URLSearchParams(location.search);
    if (film(q.get('film'))) order.films = [q.get('film')];
    if (C.lengths.some(function (l) { return l.id === q.get('length'); })) order.length = q.get('length');
    if (q.get('format') === 'qr') setFrame(false);
    // Back from a payment that was not finished: everything is still there.
    if (q.get('resume')) API.call('order', { token: q.get('resume') }).then(function (o) {
      if (o.status !== 'pending') { location.replace('/pages/studio-track.html?o=' + encodeURIComponent(q.get('resume'))); return; }
      order = { films: o.films.map(function (f) { return f.film; }), length: o.length, kid: o.kid, age: String(o.age), tel: o.tel };
      setFrame(o.frame);
      $('st-kid').value = o.kid; $('st-tel').value = o.tel;
      var a = document.querySelector('input[name="age"][value="' + Number(o.age) + '"]'); if (a) a.checked = true;
      history.replaceState(null, '', location.pathname + '#receive');
      renderOrder();
    }, function () {});
    function setFrame(on) { order.frame = on; document.querySelector('input[name="format"][value="' + (on ? 'frame' : 'qr') + '"]').checked = true; }
    $('st-pick').addEventListener('click', function (e) {
      var b = e.target.closest('[data-film]');
      if (!b) return;
      var id = b.getAttribute('data-film'), i = order.films.indexOf(id);
      if (i !== -1) order.films.splice(i, 1); else if (order.films.length < C.maxFilms) order.films.push(id);
      renderOrder();
      document.querySelector('[data-film="' + id + '"]').focus({ preventScroll: true });
    });
    document.querySelectorAll('input[name="format"]').forEach(function (r) {
      r.addEventListener('change', function () { order.frame = r.value === 'frame'; renderOrder(); });
    });
    $('st-lengths-pick').addEventListener('change', function (e) {
      order.length = e.target.value; renderOrder();
      document.querySelector('input[name="length"]:checked').focus({ preventScroll: true });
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
    // The browser's back button after Stripe brings the page back as it was left.
    window.addEventListener('pageshow', function () { busy = false; renderOrder(); });
    window.addEventListener('hashchange', function () { renderOrder(); scrollTo(0, 0); });
  }

  // ── Film page: what a QR code opens ──
  var shown = null;                          // { film, kid, video } | { off } | { missing }
  function renderFilm() {
    if (!$('st-film') || !shown) return;
    var ok = !!shown.video, demo = shown.demo;
    $('st-film-box').hidden = !ok; $('st-film-none').hidden = ok; $('st-film-demo').hidden = !demo;
    if (ok) {
      var kid = demo ? demoKid() : shown.kid, f = film(shown.film);
      $('st-film-title').innerHTML = f ? title(f, kid) : esc(kid);
      $('st-film-star').innerHTML = fill('studio_starring', { name: '<bdi>' + esc(kid) + '</bdi>' });
    } else {
      $('st-none-title').textContent = tr(shown.off ? 'studio_off' : shown.wait ? 'studio_loading' : shown.net ? 'studio_x_net' : 'studio_nf');
      $('st-none-text').textContent = shown.off ? tr('studio_off_d') : shown.wait || shown.net ? '' : tr('studio_nf_d');
    }
  }
  function wireFilm() {
    var v = $('st-film'), b = $('st-tv-btn');
    if (!v || !b) return;
    var code = location.pathname.split('/')[2] || 'demo';
    function show(r) { shown = r; if (r.video) { v.src = r.video; if (r.demo) v.poster = '/assets/studio/trailer.webp'; } renderFilm(); }
    if (code === 'demo') show({ demo: true, film: EXCERPT.id, video: '/video/studio-lanterns.mp4' });
    else if (API.demo) show({ missing: true });
    else {
      show({ wait: true });
      API.call('film', { code: code }).then(show, function (e) { show(e.code === 'not_found' ? { missing: true } : { net: true }); });
    }
    function help() { $('st-tv-help').hidden = false; b.setAttribute('aria-expanded', 'true'); }
    b.addEventListener('click', function () {
      // iPhone / Mac: AirPlay list. Chrome: Chromecast list. Anything else: how to do it by hand.
      if (typeof v.webkitShowPlaybackTargetPicker === 'function') { v.webkitShowPlaybackTargetPicker(); help(); }
      else if (v.remote && v.remote.prompt) v.remote.prompt().catch(help);
      else help();
    });
  }

  var extra = [];
  function render() { renderStatic(); renderOrder(); renderFilm(); extra.forEach(function (fn) { fn(); }); }
  function renderInLanguage() {
    render();
    if (typeof loadLanguage === 'function') loadLanguage(getCurrentLang()).then(render, function () {});
  }
  // For js/studio-track.js
  window.Studio = { tr: tr, fill: fill, esc: esc, film: film, title: title, poster: poster, filmUrl: filmUrl, qrOf: qrOf, onRender: function (fn) { extra.push(fn); } };
  wireOrder();
  wireFilm();
  renderInLanguage();
  document.addEventListener('languageChanged', renderInLanguage);
})();
