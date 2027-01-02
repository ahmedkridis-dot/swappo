/* ============================================
   Swappo Studio — film list, poster, order screens, film page.
   Films, lengths and prices: js/studio-catalog.js. Server: js/studio-api.js.
   What the parent types stays in this browser tab until the payment.
   ============================================ */
(function () {
  'use strict';

  var C = window.STUDIO_CATALOG, API = window.StudioAPI;

  function sold(id) { return C.orderable(id, API.demo || API.test); }   // only finished films can be ordered
  function img(src) { return src ? '<img src="' + src + '" alt="" loading="lazy">' : ''; }
  var FILMS = C.films.map(function (f) {
    return { id: f.id, season: f.season, art: img(f.poster), print: img(f.print || f.poster) };
  });
  var LENGTHS = C.sold();
  var EXCERPT = FILMS[C.films.findIndex(function (f) { return f.excerpt; })] || FILMS[0];   // the film of the 10-second excerpt

  var $ = function (id) { return document.getElementById(id); };
  function tr(key) { return typeof t === 'function' ? t(key) : key; }
  function demoKid(f) { return tr('studio_demo_kid' + (f && f !== EXCERPT ? '_' + f.id : '')); }   // imaginary child of each poster
  function esc(v) { return String(v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function fill(key, vars) { return tr(key).replace(/\{(\w+)\}/g, function (_, k) { return vars[k]; }); }
  function minutes(l) { return fill(l.minutes > 10 ? 'studio_minutes_many' : 'studio_minutes', { n: l.minutes }); }   // Arabic changes the noun above ten
  function film(id) { return FILMS.filter(function (f) { return f.id === id; })[0]; }
  // Isolated so that a Latin name inside Arabic or Urdu keeps its order.
  function title(f, kid) { return fill('studio_film_' + f.id, { name: '<bdi>' + esc(kid) + '</bdi>' }); }

  // The address printed on posters: always the official site, except in the demo.
  function filmUrl(code) { return (!code || code === 'demo' || (window.StudioAPI && StudioAPI.test) ? location.origin : 'https://www.swappo.ae') + '/f/' + (code || 'demo'); }
  function qrOf(code) {
    var q = qrcode(0, 'M');
    q.addData(filmUrl(code));
    q.make();
    return q;
  }
  function qr(code) { return typeof qrcode === 'function' ? qrOf(code).createSvgTag({ cellSize: 4, margin: 0, scalable: true }) : ''; }
  // The printed poster: the child's name and the title of the film at the top, a
  // small QR code at the bottom right. Everything scales with the poster's width.
  var WIDTH = { key: .8, guardian: .43, moon: .98, dino: .4, lanterns: .8 }, CAP = { key: 11, guardian: 15, moon: 9.5, dino: 18, lanterns: 10.5 };
  function poster(f, kid, code) {
    var lang = typeof getCurrentLang === 'function' ? getCurrentLang() : 'en';
    function size(text, cap) {                 // widest letter size that keeps the line on the poster
      var w = lang === 'ar' || lang === 'ur' ? .47 : lang === 'ru' && f.id !== 'dino' ? .66 : WIDTH[f.id] || .6;
      return Math.min(cap, 86 / (text.length * w)).toFixed(2) + 'cqw';
    }
    var cap = lang === 'ar' || lang === 'ur' ? 15 : CAP[f.id] || 10, lines = tr('studio_p_' + f.id).split('|');
    var by = fill('studio_p_in', { name: kid });
    return '<span class="st-poster st-poster--' + esc(f.id) + '">' + (f.print || '') +
      '<span class="st-poster-title"><small style="font-size:' + size(by, cap * .42) + '">' + fill('studio_p_in', { name: '<bdi>' + esc(kid) + '</bdi>' }) + '</small>' +
      (f.print ? lines : []).map(function (l, i) { return '<b style="font-size:' + size(l, i || lines.length < 2 ? cap : cap * .72) + '">' + esc(l) + '</b>'; }).join('') +
      '</span><span class="st-qr">' + qr(code) + '</span></span>';
  }
  // The framed poster, close up ('near') or on the wall of a child's room ('wall').
  function room(view, f, kid) {
    return '<span class="st-room st-room--' + view + '"><span><img src="/assets/studio/room-' + view + '.webp" alt="" loading="lazy"><span class="st-hung">' + poster(f, kid) + '</span></span></span>';
  }
  function cardInner(f, kid) {
    return '<span class="product-img">' + f.art + (!sold(f.id) || f.season ? '<span class="st-tag' + (sold(f.id) ? ' st-tag--season' : '') + '">' + esc(tr(!sold(f.id) ? 'studio_in_prep' : 'studio_season_' + f.season)) + '</span>' : '') + '</span>' +
      '<span class="st-film-body"><h3>' + title(f, kid) + '</h3><p>' + esc(tr('studio_film_' + f.id + '_d')) + '</p>' + (sold(f.id) ? '' : '<p class="st-soon-note">' + esc(tr('studio_soon')) + '</p>') + '</span>';
  }

  // A film still in preparation: shown, but neither a link nor a button.
  function soon(f, kid) { return '<div class="product-card st-soon">' + cardInner(f, kid) + '</div>'; }
  function soldFirst(list) { return list.filter(function (f) { return sold(f.id); }).concat(list.filter(function (f) { return !sold(f.id); })); }

  // ── Landing + film page ──
  function renderStatic() {
    var list = $('st-films');
    if (list) list.innerHTML = soldFirst(FILMS.filter(function (f) { return !list.hasAttribute('data-others') || f !== EXCERPT; })).map(function (f) {
      return !sold(f.id) ? soon(f, demoKid(f)) : '<a class="product-card" href="/pages/studio-order.html?film=' + f.id + '">' + cardInner(f, demoKid(f)) + '</a>';
    }).join('');
    var p = $('st-poster');
    if (p) p.innerHTML = room('wall', EXCERPT, demoKid());
    var plans = $('st-lengths');
    if (plans) {
      var one = LENGTHS.length < 2;
      $('st-offers-title').textContent = !one ? tr('studio_len_title') : fill('studio_q_title', { min: minutes(LENGTHS[0]) });
      plans.classList.toggle('st-one', one);
      plans.innerHTML = LENGTHS.map(function (l) {
        return '<div class="plan-card"><div class="plan-name">' + esc(one ? minutes(l) : tr('studio_len_' + l.id)) + '</div>' +
          '<div class="st-minutes">' + (one ? '' : esc(minutes(l)) + ' · ') + 'HD</div>' +
          '<div class="plan-price"><span>' + l.price + '</span> <span class="currency">AED</span>' + (C.pricesFinal ? '' : ' <small>' + esc(tr('studio_test_price')) + '</small>') + '</div>' +
          '<ul class="plan-features">' + ['studio_q_hd_d', 'studio_f_whatsapp', 'studio_f_qr'].map(function (k) {
            return '<li><i class="fas fa-check" aria-hidden="true"></i> <span>' + esc(tr(k)) + '</span></li>';
          }).join('') + '</ul><a href="/pages/studio-order.html?length=' + l.id + '" class="plan-cta">' + esc(tr('studio_choose')) + '</a></div>';
      }).join('');
    }
    document.querySelectorAll('[data-demo-only]').forEach(function (el) {
      el.hidden = !API.demo && !API.test;
      if (API.test) el.querySelector('span').textContent = tr('studio_card_note');
    });
    document.querySelectorAll('[data-from-price]').forEach(function (el) { el.textContent = fill('studio_from', { min: minutes(LENGTHS[0]), n: LENGTHS[0].price }) + (C.pricesFinal ? '' : ' (' + tr('studio_test_price') + ')'); });
    document.querySelectorAll('[data-4k-price]').forEach(function (el) { el.textContent = fill('studio_4k_add', { n: C.price4k }); });
    document.querySelectorAll('[data-frame-price]').forEach(function (el) { el.textContent = fill('studio_frame_add', { n: C.framePrice }); });
  }

  // ── Order ──
  var order = { films: [], length: LENGTHS[0].id, uhd: false, kid: '', age: '', tel: '', frame: false }, busy = false;
  var STEPS = ['film', 'child', 'receive'];
  function stepNow() { var s = location.hash.slice(1); return STEPS.indexOf(s) === -1 ? 'film' : s; }
  function allowed(step) {
    if (step !== 'film' && !order.films.length) return 'film';
    if (step === 'receive' && !(order.kid && order.age && order.tel)) return 'child';
    return step;
  }
  function chooseLength(id) { if (LENGTHS.some(function (l) { return l.id === id; })) order.length = id; }   // only if it is still sold
  function renderOrder() {
    if (!$('st-order')) return;
    var step = allowed(stepNow()), n = STEPS.indexOf(step), count = order.films.length;
    if (step !== stepNow()) history.replaceState(null, '', location.pathname + location.search + '#' + step);
    STEPS.forEach(function (s) { $('st-step-' + s).hidden = s !== step; });
    $('st-progress').style.width = (n + 1) * 33.34 + '%';
    $('st-stepn').textContent = fill('studio_step', { n: n + 1 });
    renderChosen();

    $('st-pick').innerHTML = soldFirst(FILMS).map(function (f) {
      return !sold(f.id) ? soon(f, order.kid || demoKid(f)) : '<button type="button" class="product-card" data-film="' + f.id + '" aria-pressed="' + (order.films.indexOf(f.id) !== -1) + '">' + cardInner(f, order.kid || demoKid(f)) + '</button>';
    }).join('');
    var len = LENGTHS.filter(function (l) { return l.id === order.length; })[0];
    $('st-length-box').hidden = LENGTHS.length < 2;
    $('st-lengths-pick').innerHTML = LENGTHS.map(function (l) {
      return '<label><input type="radio" name="length" value="' + l.id + '"' + (l === len ? ' checked' : '') + '><b class="st-len-n">' + l.minutes + '</b><span><b>' +
        esc(tr('studio_len_' + l.id)) + '</b><span>' + l.price + ' AED</span></span></label>';
    }).join('');

    var total = C.total(order), go = $('st-go');
    go.disabled = busy || (step === 'film' && !count);
    go.textContent = busy ? tr('studio_pay_wait') : step === 'film' && !count ? tr(FILMS.some(function (f) { return sold(f.id); }) ? 'studio_pick_one' : 'studio_in_prep') : step !== 'receive' ? tr('studio_continue') + ' · ' + total + ' AED'
      : fill(API.demo ? 'studio_pay_test' : 'studio_pay', { n: total });

    if (step === 'receive') {
      renderReceive();
      document.querySelector('[data-4k-short]').textContent = '+ ' + C.price4k * count + ' AED';   // for every film of the order
      $('st-sum').innerHTML = order.films.map(function (id) {
        return '<div class="st-sum-row"><span>' + title(film(id), order.kid) + ' · ' + esc(minutes(len)) + ' · HD</span><span>' + len.price + ' AED</span></div>';
      }).join('') +
        (order.uhd ? '<div class="st-sum-row"><span>' + esc(tr('studio_4k')) + (count > 1 ? ' × ' + count : '') + '</span><span>' + C.price4k * count + ' AED</span></div>' : '') +
        (order.frame ? '<div class="st-sum-row"><span>' + esc(tr('studio_frame_line')) + (count > 1 ? ' × ' + count : '') + '</span><span>' + C.framePrice * count + ' AED</span></div>' : '') +
        '<div class="st-sum-row"><span>' + esc(tr('studio_total')) + (C.pricesFinal ? '' : ' (' + esc(tr('studio_test_price')) + ')') + '</span><span>' + total + ' AED</span></div>';
    }
    keep();
  }
  // The film chosen, reminded above the form; its title takes the child's name as it is typed.
  function renderChosen() {
    var kid = $('st-kid').value.trim();
    $('st-chosen').innerHTML = order.films.map(function (id) {
      var f = film(id);
      return '<div>' + f.art + '<b>' + (kid ? title(f, kid) : esc(tr('studio_p_' + id).replace('|', ' '))) + '</b></div>';
    }).join('');
  }
  // Kept in this tab only, so that a reload or a phone call does not empty the form.
  // Erased once the order is paid (js/studio-track.js) or when the tab is closed.
  var KEEP = 'studio-order';
  function keep() { try { sessionStorage.setItem(KEEP, JSON.stringify(Object.assign({}, order, { kid: $('st-kid').value, tel: $('st-tel').value }))); } catch (e) {} }
  function phone(v) { var d = v.replace(/\D/g, ''); return d.length >= 9 && d.length <= 15 ? d : ''; }
  function fillForm(tel) {
    $('st-kid').value = order.kid; $('st-tel').value = tel || order.tel; $('st-4k').checked = order.uhd;
    var a = document.querySelector('input[name="age"][value="' + Number(order.age) + '"]'); if (a) a.checked = true;
    document.querySelector('input[name="format"][value="' + (order.frame ? 'frame' : 'qr') + '"]').checked = true;
  }
  function restore() {
    var k; try { k = JSON.parse(sessionStorage.getItem(KEEP)); } catch (e) {}
    if (!k || !Array.isArray(k.films)) return '';
    order.films = k.films.filter(sold); chooseLength(k.length);
    order.uhd = k.uhd === true; order.frame = k.frame === true;
    order.kid = String(k.kid || '').trim().slice(0, 14); order.age = String(k.age || ''); order.tel = phone(String(k.tel || ''));
    return String(k.tel || '');
  }
  // What the parent gets, shown with the film they chose and the child's name.
  var onWall = '';
  function renderReceive() {
    [false, true].forEach(function (framed) {      // the full price of each choice
      $(framed ? 'st-recv-p1' : 'st-recv-p0').textContent = C.total({ films: order.films, length: order.length, uhd: order.uhd, frame: framed }) + ' AED';
    });
    if (order.films.indexOf(onWall) === -1) onWall = order.films[0];
    var f = film(onWall), key = [onWall, order.kid, order.films.join(), tr('studio_recv_near')].join('|');
    if ($('st-recv-room').getAttribute('data-for') === key) return;
    $('st-recv-room').setAttribute('data-for', key);
    $('st-recv-qr').innerHTML = '<span class="st-qr">' + qr() + '</span>';
    $('st-recv-room').innerHTML = ['near', 'wall'].map(function (v) {
      return '<span class="st-shot">' + room(v, f, order.kid) + '<span>' + esc(tr('studio_recv_' + v)) + '</span></span>';
    }).join('');
    $('st-recv-ex').innerHTML = fill('studio_recv_ex', { name: '<bdi>' + esc(order.kid) + '</bdi>' });
    $('st-recv-films').innerHTML = order.films.length < 2 ? '' : order.films.map(function (id) {
      return '<button type="button" data-onwall="' + id + '" aria-pressed="' + (id === onWall) + '">' + title(film(id), order.kid) + '</button>';
    }).join('');
  }
  var REASONS = { closed: 'studio_x_closed', not_configured: 'studio_x_closed', price_changed: 'studio_x_price', too_many: 'studio_x_many', not_ready: 'studio_x_ready' };
  function pay() {
    if (busy) return;
    busy = true; err('st-e-pay', ''); renderOrder();
    API.call('checkout', {
      films: order.films, length: order.length, uhd: order.uhd, frame: order.frame, kid: order.kid, age: Number(order.age), tel: order.tel,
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
    order.tel = phone($('st-tel').value);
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
    var tel = restore();
    var picked = sold(q.get('film')) && film(q.get('film'));
    if (picked) order.films = [picked.id];
    chooseLength(q.get('length'));
    if (q.get('format') === 'qr') order.frame = false;
    fillForm(tel);
    // These choices are taken into account: a reload must not bring them back. A film
    // chosen on the page before is not asked for again.
    ['film', 'length', 'format'].forEach(function (k) { q.delete(k); });
    if (location.search) history.replaceState(null, '', location.pathname + (String(q) ? '?' + q : '') + (picked && !location.hash && LENGTHS.length < 2 ? '#child' : location.hash));
    // Back from a payment that was not finished: everything is still there.
    if (q.get('resume')) API.call('order', { token: q.get('resume') }).then(function (o) {
      if (o.status !== 'pending') { location.replace('/pages/studio-track.html?o=' + encodeURIComponent(q.get('resume'))); return; }
      order.films = o.films.map(function (f) { return f.film; }).filter(sold); order.kid = o.kid; order.age = String(o.age); order.tel = o.tel;
      chooseLength(o.length); order.uhd = !!o.uhd; order.frame = !!o.frame;
      fillForm();
      history.replaceState(null, '', location.pathname + '#receive');
      renderOrder();
    }, function () { if (!order.films.length) err('st-e-film', 'studio_x_resume'); });
    function setFrame(on) { order.frame = on; document.querySelector('input[name="format"][value="' + (on ? 'frame' : 'qr') + '"]').checked = true; }
    $('st-pick').addEventListener('click', function (e) {
      var b = e.target.closest('[data-film]');
      if (!b) return;
      var id = b.getAttribute('data-film'), i = order.films.indexOf(id);
      if (i !== -1) order.films.splice(i, 1); else if (order.films.length < C.maxFilms) order.films.push(id);
      err('st-e-film', '');
      renderOrder();
      document.querySelector('[data-film="' + id + '"]').focus({ preventScroll: true });
    });
    document.querySelectorAll('input[name="format"]').forEach(function (r) {
      r.addEventListener('change', function () { order.frame = r.value === 'frame'; renderOrder(); });
    });
    $('st-lengths-pick').addEventListener('change', function (e) {
      chooseLength(e.target.value); renderOrder();
      document.querySelector('input[name="length"]:checked').focus({ preventScroll: true });
    });
    $('st-recv-films').addEventListener('click', function (e) {
      var b = e.target.closest('[data-onwall]');
      if (!b) return;
      onWall = b.getAttribute('data-onwall'); setFrame(true); renderOrder();
      document.querySelector('[data-onwall="' + onWall + '"]').focus({ preventScroll: true });
    });
    $('st-4k').addEventListener('change', function () { order.uhd = this.checked; renderOrder(); });
    $('st-go').addEventListener('click', next);
    $('st-child-form').addEventListener('submit', function (e) { e.preventDefault(); next(); });
    $('st-change-film').addEventListener('click', function () { location.hash = 'film'; });
    $('st-order').addEventListener('input', keep);
    $('st-kid').addEventListener('input', function () { err('st-e-kid', ''); renderChosen(); });
    $('st-tel').addEventListener('input', function () { err('st-e-tel', ''); });
    document.querySelector('.st-ages').addEventListener('change', function (e) { order.age = e.target.value; err('st-e-age', ''); keep(); });
    $('st-back').addEventListener('click', function () {
      var s = stepNow();
      if (s === 'film') location.href = '/pages/studio.html';
      else location.hash = s === 'child' ? 'film' : 'child';
    });
    // The browser's back button after Stripe brings the page back as it was left.
    window.addEventListener('pageshow', function () { busy = false; renderOrder(); });
    window.addEventListener('hashchange', function () {
      renderOrder(); scrollTo(0, 0);
      document.querySelector('#st-step-' + stepNow() + ' h1').focus({ preventScroll: true });   // screen readers hear the new step
    });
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
