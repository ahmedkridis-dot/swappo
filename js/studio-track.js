/* ============================================
   Swappo Studio — the parent's private page: payment → photos and consent →
   character → film and QR code. Opened with the secret link (?o=<token>).
   Needs js/studio.js (window.Studio) and js/studio-api.js.
   ============================================ */
(function () {
  'use strict';
  var S = window.Studio, API = window.StudioAPI, C = window.STUDIO_CATALOG;
  var box = document.getElementById('st-track');
  if (!box) return;
  var token = new URLSearchParams(location.search).get('o') || '';
  var CONSENT_VERSION = '2027-01';        // same as supabase/functions/studio; change both with the text
  var TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
  var DONE = { pending: 0, expired: 0, paid: 1, photos: 2, character: 2, production: 3, ready: 4, delivered: 5, refunded: 0 };
  var o = null, failed = null, files = [], busy = false, error = '', sure = false, changing = false, typed = {}, sent = -1, polls = 0;

  function h(key) { return S.esc(S.tr(key)); }
  function btn(act, key, style) {
    return '<button type="button" class="btn-pill ' + (style || 'btn-pill-teal') + '" data-act="' + act + '"' + (busy ? ' disabled' : '') + '>' + h(busy && act === 'send' ? 'studio_t_sending' : key) + '</button>';
  }
  function block(title, text, more) { return '<h2 tabindex="-1">' + h(title) + '</h2>' + (text ? '<p>' + h(text) + '</p>' : '') + (more || ''); }

  function steps() {
    var n = DONE[o.status], list = ['studio_t_s1', 'studio_t_s2', 'studio_t_s3', 'studio_t_s4'].concat(o.frame ? ['studio_t_s5'] : []);
    return '<ol class="st-steps">' + list.map(function (k, i) {
      return '<li class="' + (i < n ? 'is-done' : i === n ? 'is-now' : '') + '"' + (i === n ? ' aria-current="step"' : '') + '><span>' + (i < n ? '<i class="fas fa-check" aria-hidden="true"></i>' : i + 1) + '</span>' + h(k) + '</li>';
    }).join('') + '</ol>';
  }
  function photoForm() {
    var chosen = API.demo || API.test
      ? '<img class="st-faces" src="/assets/studio/faces.webp" alt="" width="1400" height="357"><div class="st-test"><i class="fas fa-flask" aria-hidden="true"></i><span>' + h('studio_t_sample') + '</span></div>'
      : (files.length ? '<ul class="st-thumbs">' + files.map(function (f, i) {
          return '<li><img src="' + S.esc(picture(f)) + '" alt=""><span>' + S.esc(f.name) + '</span><button type="button" data-act="remove" data-i="' + i + '" aria-label="' + h('studio_t_remove') + ' (' + (i + 1) + ')"><i class="fas fa-xmark" aria-hidden="true"></i></button></li>';
        }).join('') + '</ul><p class="st-note" role="status">' + S.esc(S.fill('studio_t_n', { n: files.length })) + '</p>' : '') +
        (files.length < 5 ? '<label class="btn-pill btn-pill-outline st-file"><input type="file" id="st-files" accept="' + TYPES.join(',') + ',.heic,.heif" multiple><i class="fas fa-camera" aria-hidden="true"></i> ' + h(files.length ? 'studio_t_more' : 'studio_t_pick') + '</label>' : '');
    return block('studio_t_ph', 'studio_t_ph_d', chosen +
      '<label class="st-consent"><input type="checkbox" id="st-ok"' + (typed.ok ? ' checked' : '') + '><span>' + h('studio_t_consent') + '</span></label>' +
      '<label class="form-label" for="st-sign">' + h('studio_t_sign') + '</label><input class="form-input" id="st-sign" type="text" maxlength="80" autocomplete="name" value="' + S.esc(typed.name || '') + '">' +
      '<p class="st-actions">' + btn('send', 'studio_t_send') + '</p>' +
      '<p class="st-note" id="st-sent" role="status">' + (sent < 0 ? '' : S.esc(S.fill('studio_t_up', { n: sent, max: files.length }))) + '</p>');
  }
  function character() {
    return block('studio_t_ch', '', (o.character ? '<img class="st-faces" src="' + S.esc(o.character) + '" alt="">' : '') +
      (changing
        ? '<label class="form-label" for="st-change">' + h('studio_t_ch_note') + '</label><textarea class="form-input" id="st-change" rows="3" maxlength="500">' + S.esc(typed.note || '') + '</textarea><p class="st-actions">' + btn('change', 'studio_t_ch_send') + '</p>'
        : '<p class="st-actions">' + btn('approve', 'studio_t_ch_ok') + btn('ask', 'studio_t_ch_no', 'btn-pill-outline') + '</p><p class="st-note">' + h('studio_t_ch_once') + '</p>'));
  }
  function films() {
    return block('studio_t_ready', o.frame && o.status === 'ready' ? 'studio_t_frame_d' : '', o.films.map(function (f, i) {
      if (!f.code) return '';
      return '<div class="st-ready"><a class="st-frame" href="' + S.esc(S.filmUrl(f.code)) + '">' + S.poster(S.film(f.film) || { id: f.film, art: '' }, o.kid, f.code) + '</a><div>' +
        '<h3>' + S.title({ id: f.film }, o.kid) + '</h3>' +
        '<p class="st-actions"><a class="btn-pill btn-pill-teal" href="' + S.esc(S.filmUrl(f.code)) + '">' + h('studio_t_open') + '</a>' +
        '<button type="button" class="btn-pill btn-pill-outline" data-act="share" data-i="' + i + '">' + h('studio_t_share') + '</button>' +
        '<button type="button" class="btn-pill btn-pill-outline" data-act="qr" data-i="' + i + '">' + h('studio_t_qr') + '</button></p>' +
        '<label class="st-switch"><input type="checkbox" role="switch" data-act="switch" data-i="' + i + '"' + (f.enabled ? ' checked' : '') + '><span><b>' + h(f.enabled ? 'studio_t_on' : 'studio_off') + '</b><span>' + h('studio_t_on_d') + '</span></span></label></div></div>';
    }).join(''));
  }
  function panel() {
    switch (o.status) {
      case 'pending': case 'expired':
        return o.status === 'expired'
          ? block('studio_t_pend', 'studio_t_exp_d', '<p class="st-actions"><a class="btn-pill btn-pill-teal" href="/pages/studio-order.html">' + h('studio_t_again') + '</a>' + btn('check', 'studio_t_check', 'btn-pill-outline') + '</p>')
          : block('studio_t_pend', 'studio_t_pend_d', '<p class="st-actions">' + btn('check', 'studio_t_check') +
            '<a class="btn-pill btn-pill-outline" href="/pages/studio-order.html?resume=' + encodeURIComponent(token) + '">' + h('studio_t_resume') + '</a></p>');
      case 'paid': return photoForm();
      case 'photos': return block('studio_t_w1', 'studio_t_w1_d');
      case 'character': return character();
      case 'production': return block('studio_t_w2', 'studio_t_w2_d');
      case 'refunded': return block('studio_t_refund');
      default: return films();
    }
  }
  function render() {
    if (!o) {
      box.innerHTML = '<h1>' + h(failed === 'not_found' ? 'studio_t_404' : failed ? 'studio_x_net' : 'studio_loading') + '</h1>' + (failed && failed !== 'not_found' ? '<p class="st-actions">' + btn('check', 'studio_t_check') + '</p>' : '') + (failed ? help() : '');
      return;
    }
    var canDelete = o.status !== 'pending' && o.status !== 'expired' && o.status !== 'paid' && !o.photosDeleted;
    box.innerHTML = '<h1>' + S.fill('studio_t_title', { name: '<bdi>' + S.esc(o.kid) + '</bdi>' }) + '</h1>' +
      '<p class="st-lead">' + h('studio_t_keep') + (API.demo ? '' : ' <button type="button" class="st-link" data-act="copy">' + h('studio_t_copy') + '</button>') + '</p>' + steps() +
      '<section class="st-panel">' + panel() + '<p class="st-err" role="alert">' + (error ? h(error) : '') + '</p></section>' +
      (canDelete ? '<p>' + (sure && o.status === 'photos' ? '<span class="st-note">' + h('studio_t_del_warn') + '</span><br>' : '') +
        '<button type="button" class="st-back" data-act="delete"><i class="fas fa-trash" aria-hidden="true"></i> ' + h(sure ? 'studio_t_del_sure' : 'studio_t_del') + '</button>' +
        (sure ? '<br><button type="button" class="st-back" data-act="keep">' + h('studio_t_del_no') + '</button>' : '') + '</p>' : '') +
      (o.photosDeleted ? '<p class="st-note">' + h('studio_t_del_ok') + '</p>' : '') +
      (API.demo && ['photos', 'production'].indexOf(o.status) !== -1 ? '<div class="st-test"><i class="fas fa-flask" aria-hidden="true"></i><button type="button" class="st-link" data-act="demo">' + h('studio_t_next') + '</button></div>' : '') +
      help();
  }
  function help() { return '<p><a class="st-back" href="https://wa.me/971543125559" target="_blank" rel="noopener"><i class="fab fa-whatsapp" aria-hidden="true"></i> ' + h('studio_t_help') + '</a></p>'; }
  function focus(sel) { var el = box.querySelector(sel); if (el) el.focus(); }
  function show(r) {                     // a new step is read out, and brought into view
    var moved = o && o.status !== r.status;
    o = r;
    if (o.status !== 'pending' && o.status !== 'expired') try { sessionStorage.removeItem('studio-order'); } catch (e) {}   // the order is placed: the form is not needed any more
    return moved;
  }

  function run(promise) {
    var moved = false;
    busy = true; error = ''; render();
    return promise.then(function (r) { moved = show(r); failed = null; changing = sure = false; }, function (e) {
      if (!o) failed = e.code || 'net';
      else error = { bad_photos: 'studio_e_photos', consent_required: 'studio_e_tick', not_found: 'studio_t_404' }[e.code] || 'studio_x_net';
      // The order moved on in another tab: show where it really is.
      if (e.code === 'wrong_step') return API.call('order', { token: token }).then(function (r) { moved = show(r); error = ''; }, function () {});
    }).then(function () { busy = false; sent = -1; render(); if (moved) focus('.st-panel h2'); poll(); });
  }
  // The page follows the order by itself: just after the payment, and when the parent comes back to it.
  function refresh() {
    if (busy || !o || API.demo || ['pending', 'photos', 'production'].indexOf(o.status) === -1) return Promise.resolve();
    return API.call('order', { token: token }).then(function (r) {
      if (!busy && r.status !== o.status) { show(r); sure = false; render(); focus('.st-panel h2'); }
    }, function () {});
  }
  function poll() {
    if (o && o.status === 'pending' && !API.demo && polls++ < 5) setTimeout(function () { refresh().then(poll); }, 3000);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
  function act(action, body) { return run(API.call(action, Object.assign({ token: token }, body))); }

  function send() {
    var name = (typed.name || '').trim();
    if (!API.demo && !API.test && (files.length < 3 || files.length > 5 || files.some(function (f) { return f.size > 10485760 || TYPES.indexOf(typeOf(f)) === -1; }))) { error = 'studio_e_photos'; render(); return focus('#st-files'); }
    if (!typed.ok) { error = 'studio_e_tick'; render(); return focus('#st-ok'); }
    if (name.length < 2) { error = 'studio_e_sign'; render(); return focus('#st-sign'); }
    if (API.demo) return act('photos-done');
    if (API.test && !files.length) {
      return run(fetch('/assets/studio/faces.webp').then(function (r) { return r.blob(); }).then(function (b) { files = [b, b, b]; return upload(name); }));
    }
    run(upload(name));
  }
  // Some browsers give no type for iPhone pictures: the end of the name tells.
  function typeOf(f) { var m = /\.(heic|heif)$/i.exec(f.name || ''); return f.type || (m ? 'image/' + m[1].toLowerCase() : ''); }
  function picture(f) { return f.url || (f.url = URL.createObjectURL(f)); }
  function upload(name) {
    return API.call('photo-urls', { token: token, consent: { ok: true, name: name, version: CONSENT_VERSION }, types: files.map(typeOf) }).then(function (r) {
      sent = 0; render();
      return Promise.all(files.map(function (f, i) {
        return fetch(r.urls[i], { method: 'PUT', headers: { 'Content-Type': typeOf(f) }, body: f }).then(function (x) {
          if (!x.ok) throw new Error('upload');
          sent++; var p = document.getElementById('st-sent'); if (p) p.textContent = S.fill('studio_t_up', { n: sent, max: files.length });
        });
      }));
    }).then(function () { return API.call('photos-done', { token: token }); }).then(function (r) { files = []; return r; });
  }
  function share(f) {
    var url = S.filmUrl(f.code);
    if (navigator.share) return navigator.share({ url: url }).catch(function () {});
    copy(url);
  }
  function copy(url) {
    function ask() { prompt(S.tr('studio_t_copy'), url); }      // no clipboard here: the link, ready to be copied by hand
    if (!navigator.clipboard) return ask();
    navigator.clipboard.writeText(url).then(function () { if (window.Toast) Toast.show(S.tr('studio_t_copied'), 'success'); }, ask);
  }
  function downloadQr(f) {
    var q = S.qrOf(f.code), n = q.getModuleCount(), cell = 24, c = document.createElement('canvas');
    c.width = c.height = (n + 8) * cell;            // 4 white modules around, as the standard asks
    var g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * cell, (y + 4) * cell, cell, cell);
    var a = document.createElement('a');
    a.href = c.toDataURL('image/png'); a.download = 'swappo-studio-' + f.code + '.png'; a.click();
  }

  box.addEventListener('input', function (e) {
    if (e.target.id === 'st-sign') typed.name = e.target.value;
    if (e.target.id === 'st-change') typed.note = e.target.value;
  });
  box.addEventListener('change', function (e) {
    if (e.target.id === 'st-ok') typed.ok = e.target.checked;
    if (e.target.id === 'st-files') {
      Array.prototype.forEach.call(e.target.files, function (f) {      // added to the ones already chosen
        if (!files.some(function (g) { return g.name === f.name && g.size === f.size && g.lastModified === f.lastModified; })) files.push(f);
      });
      error = files.length > 5 ? 'studio_e_photos' : ''; render(); focus(files.length < 5 ? '#st-files' : '#st-ok');
    }
    if (e.target.getAttribute('data-act') === 'switch') act('film-switch', { code: o.films[e.target.getAttribute('data-i')].code, enabled: e.target.checked });
  });
  box.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]');
    if (!b || busy) return;
    var f = o && o.films[b.getAttribute('data-i')];
    switch (b.getAttribute('data-act')) {
      case 'check': return act('order');
      case 'send': return send();
      case 'approve': return act('character', { ok: true });
      case 'remove': { var gone = files.splice(b.getAttribute('data-i'), 1)[0]; if (gone.url) URL.revokeObjectURL(gone.url); error = files.length > 5 ? 'studio_e_photos' : ''; render(); return focus(files.length < 5 ? '#st-files' : '[data-act=remove]'); }
      case 'copy': return copy(location.href);
      case 'keep': sure = false; render(); return focus('[data-act=delete]');
      case 'ask': changing = true; render(); return focus('#st-change');
      case 'change': if (!(typed.note || '').trim()) { document.getElementById('st-change').focus(); return; } return act('character', { ok: false, note: typed.note });
      case 'delete': if (!sure) { sure = true; render(); return focus('[data-act=keep]'); } return act('photos-delete');
      case 'demo': return act('demo-next');
      case 'share': return share(f);
      case 'qr': return downloadQr(f);
    }
  });
  // A picture this browser cannot draw (HEIC outside Apple devices): its name is shown instead.
  box.addEventListener('error', function (e) { if (e.target.closest && e.target.closest('.st-thumbs')) e.target.remove(); }, true);
  S.onRender(render);
  act('order');
})();
