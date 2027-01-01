/* ============================================
   Swappo Studio — talks to the "studio" function (supabase/functions/studio).

   StudioAPI.call(action, body) → Promise. Errors carry .code ('not_found', …).
   While STUDIO_CATALOG.sales is 'demo', the same answers come from a fake order
   kept in this browser tab: nothing is sent, charged or stored on a server.
   Delete the demo half of this file once sales are open.
   ============================================ */
(function () {
  'use strict';
  var C = window.STUDIO_CATALOG;
  var DEMO = C.sales !== 'open';
  var URL_ = 'https://cbhdjqionkvqiflmqchu.supabase.co/functions/v1/studio';

  function refused(code) { var e = new Error(code); e.code = code; return e; }

  function real(action, body) {
    return fetch(URL_, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({}, body, { action: action }))
    }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) throw refused(j.error || 'server'); return j; });
    });
  }

  // ── Demo order ──
  var KEY = 'studio-demo-order';
  function load() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { return null; } }
  function save(o) { try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} return o; }
  function sample() {
    return { status: 'paid', kid: typeof t === 'function' ? t('studio_demo_kid') : 'Rayan', age: 6, length: 'short', frame: true,
      total: C.total({ films: [C.films[0].id], length: 'short', frame: true }), films: [{ film: C.films[0].id, enabled: true }] };
  }
  var NEXT = { paid: 'photos', photos: 'character', character: 'production', production: 'ready' };
  function view(o) {
    var ready = o.status === 'ready';
    return Object.assign({ test: true }, o, {
      character: ['character', 'production', 'ready'].indexOf(o.status) === -1 ? null : '/assets/studio/faces.webp',
      films: o.films.map(function (f) { return { film: f.film, enabled: f.enabled, code: ready ? 'demo' : null }; })
    });
  }
  function demo(action, b) {
    var o = load() || sample();
    if (action === 'checkout') {
      save({ status: 'paid', kid: b.kid, age: b.age, tel: b.tel, length: b.length, frame: b.frame, total: b.total,
        films: b.films.map(function (id) { return { film: id, enabled: true }; }) });
      return Promise.resolve({ url: '/pages/studio-track.html?o=demo' });
    }
    if (action === 'photos-done') { o.status = 'photos'; o.photosDeleted = false; }
    if (action === 'photos-delete') { o.photosDeleted = true; if (o.status === 'photos') o.status = 'paid'; }
    if (action === 'character') o.status = b.ok ? 'production' : 'photos';
    if (action === 'film-switch') o.films.forEach(function (f) { f.enabled = b.enabled; });
    if (action === 'demo-next') o.status = NEXT[o.status] || o.status;
    return Promise.resolve(view(save(o)));
  }

  window.StudioAPI = { demo: DEMO, call: DEMO ? demo : real };
})();
