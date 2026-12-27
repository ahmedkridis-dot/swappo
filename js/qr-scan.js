/* ============================================
   Swappo — QR scanner (inside the mobile app only)
   On the web the other swapper scans with the phone's camera, which opens
   the browser. Someone using the app is not signed in there, so the app has
   its own scanner: it reads the code and opens confirm.html in place.
   Any element with data-swp-scan opens it. Decoder: js/vendor/jsQR.js,
   loaded on first use.
   ============================================ */
(function () {
  'use strict';
  if (window.SwappoScan) return;
  function tr(k, f) { var v = (typeof window.t === 'function') ? window.t(k) : ''; return (v && v !== k) ? v : f; }

  // Only Swappo confirmation links are followed.
  function tokenFrom(text) {
    try {
      var u = new URL(text);
      if (!/^(www\.)?swappo\.ae$/.test(u.hostname) && u.host !== location.host) return null;
      if (!/\/confirm(\.html)?$/.test(u.pathname)) return null;
      return u.searchParams.get('t');
    } catch (e) { return null; }
  }

  function loadDecoder() {
    if (window.jsQR) return Promise.resolve();
    return new Promise(function (ok, ko) {
      var s = document.createElement('script');
      s.src = '/js/vendor/jsQR.js'; s.onload = ok; s.onerror = ko;
      document.head.appendChild(s);
    });
  }

  async function open() {
    if (document.getElementById('swp-scan')) return;
    var o = document.createElement('div');
    o.id = 'swp-scan';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.style.cssText = 'position:fixed;inset:0;z-index:9900;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Inter,sans-serif;';
    o.innerHTML = '<video playsinline muted autoplay style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;"></video>' +
      '<div style="position:relative;width:240px;height:240px;border:3px solid #09B1BA;border-radius:24px;box-shadow:0 0 0 2000px rgba(0,0,0,.45);"></div>' +
      '<p style="position:relative;margin:24px 24px 0;text-align:center;font-size:15px;font-weight:600;" role="status">' + tr('scan_hint', "Point the camera at the other member's QR code") + '</p>' +
      '<button type="button" style="position:relative;margin-top:24px;min-height:46px;padding:12px 28px;border:0;border-radius:12px;background:#fff;color:#171717;font:700 15px Inter,sans-serif;">' + tr('avatar_modal_cancel', 'Cancel') + '</button>';
    document.body.appendChild(o);
    var video = o.querySelector('video'), stream = null, stopped = false;
    function close() {
      stopped = true;
      if (stream) stream.getTracks().forEach(function (tk) { tk.stop(); });
      o.remove();
    }
    o.querySelector('button').addEventListener('click', close);
    try {
      var got = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }),
        loadDecoder()
      ]);
      stream = got[0];
      if (stopped) { close(); return; }
      video.srcObject = stream;
      await video.play();
    } catch (e) {
      console.warn('[scan]', e && e.name);
      if (!stopped) o.querySelector('p').textContent = tr('scan_no_camera', 'The camera is not available. Allow it for Swappo in your phone settings, then try again.');
      return;
    }
    var c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true });
    (function tick() {
      if (stopped) return;
      if (video.videoWidth) {
        var k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
        c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
        ctx.drawImage(video, 0, 0, c.width, c.height);
        var hit = window.jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
        var token = hit && tokenFrom(hit.data);
        if (token) { close(); location.href = '/pages/confirm.html?t=' + encodeURIComponent(token); return; }
      }
      setTimeout(tick, 120);
    })();
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-swp-scan]');
    if (b) { e.preventDefault(); open(); }
  });
  window.SwappoScan = { open: open, _tokenFrom: tokenFrom };
})();
