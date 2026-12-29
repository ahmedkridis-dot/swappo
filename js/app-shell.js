/* ============================================
   Swappo — app shell (inside the Capacitor wrapper only)
   The site is loaded as-is by the iOS / Android app. This file makes it
   feel like an app instead of a website in a frame:
     · bottom tab bar — Home · Market · Drop · Gifts · My Swaps
       (hidden on full-screen tasks: product, chat, publish, sign-in — those
       get a back button in the header instead)
     · no cookie banner (nothing to consent to in the app), no duplicate
       "Drop an Item" button in the header
     · notch / home-indicator safe areas, status bar style (viewport-fit is
       set by the inline "swp-app-boot" snippet in each page's <head>, before
       the first layout)
     · location through the native plugin (one system prompt, no web prompt)
     · "No connection" screen instead of a browser error page
     · Android back button → history
   Activates when window.Capacitor says we are native. For a browser test:
   ?app=1 on any page turns the simulation on, ?app=0 turns it off.
   Web visitors never see any of this.
   ============================================ */
(function () {
  'use strict';
  if (window.SwappoAppShell) return;

  var cap = window.Capacitor;
  var native = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  var platform = native && typeof cap.getPlatform === 'function' ? cap.getPlatform() : 'web';
  try {
    var q = new URLSearchParams(location.search);
    if (q.get('app') === '1') localStorage.setItem('swp_app_sim', '1');
    if (q.get('app') === '0') localStorage.removeItem('swp_app_sim');
  } catch (e) {}
  var sim = false;
  try { sim = localStorage.getItem('swp_app_sim') === '1'; } catch (e) {}
  if (!native && !sim) return;

  var html = document.documentElement;
  html.classList.add('swp-app');
  if (native) html.classList.add('swp-native', 'swp-' + platform);

  // ── Location: one native permission, no web prompt ──
  // Inside the app, navigator.geolocation makes WKWebView ask
  // "www.swappo.ae would like to use your current location" on every page
  // (seen on the first simulator screenshots, 2026-12-14). Route the two
  // calls the site uses through the native Geolocation plugin instead: iOS /
  // Android then ask once, with the app's own permission dialog.
  (function geoShim() {
    var G = native && cap.Plugins && cap.Plugins.Geolocation;
    if (!G || !navigator.geolocation) return;
    function fail(cb, e) {
      var msg = (e && e.message) || 'Location unavailable';
      if (cb) cb({ code: /denied|permission/i.test(msg) ? 1 : 2, message: msg, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
    }
    function opts(o) {
      o = o || {};
      return { enableHighAccuracy: !!o.enableHighAccuracy, timeout: o.timeout || 10000, maximumAge: o.maximumAge || 0 };
    }
    var shim = {
      getCurrentPosition: function (ok, err, o) {
        G.getCurrentPosition(opts(o)).then(function (pos) { if (ok) ok(pos); }, function (e) { fail(err, e); });
      },
      watchPosition: function (ok, err, o) {
        var id = Math.floor(Math.random() * 1e9), handle = null, cleared = false;
        G.watchPosition(opts(o), function (pos, e) { if (e) fail(err, e); else if (pos && ok) ok(pos); })
          .then(function (h) { handle = h; if (cleared) G.clearWatch({ id: h }); }, function (e) { fail(err, e); });
        shim._w[id] = function () { cleared = true; if (handle) G.clearWatch({ id: handle }); };
        return id;
      },
      clearWatch: function (id) { if (shim._w[id]) { shim._w[id](); delete shim._w[id]; } },
      _w: {}
    };
    try { Object.defineProperty(navigator, 'geolocation', { value: shim, configurable: true }); } catch (e) {}
    if (navigator.geolocation !== shim) {
      try {
        navigator.geolocation.getCurrentPosition = shim.getCurrentPosition;
        navigator.geolocation.watchPosition = shim.watchPosition;
        navigator.geolocation.clearWatch = shim.clearWatch;
      } catch (e2) {}
    }
    window.__swpGeoShim = (navigator.geolocation === shim) ? 'replaced' : 'patched';
  })();

  var inPages = /\/pages\//.test(location.pathname);
  var P = inPages ? '' : 'pages/';
  var HOME = inPages ? '../index.html' : 'index.html';
  var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  var FULLSCREEN = ['product.html', 'chat.html', 'publier.html', 'login.html', 'onboarding.html', 'confirm.html', 'reset-password.html'];
  var showTabs = FULLSCREEN.indexOf(page) === -1;

  // The pricing page only exists on the website.
  if (page === 'pricing.html') { location.replace(HOME); return; }

  // A link to another Swappo page stays in the app: target="_blank" and
  // window.open() would leave for the phone's browser, where the member is
  // not signed in.
  function sameSite(url) {
    try { return new URL(url, location.href).host.replace(/^www\./, '') === location.host.replace(/^www\./, ''); } catch (e) { return false; }
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[target="_blank"][href]');
    if (a && sameSite(a.href)) { e.preventDefault(); location.href = a.href; }
  });
  var openOutside = window.open;
  window.open = function (url) {
    if (url && sameSite(url)) { location.href = url; return window; }
    return openOutside.apply(window, arguments);
  };

  function tr(key, fallback) {
    if (typeof window.t !== 'function') return fallback;
    var v = window.t(key);
    return (v && v !== key) ? v : fallback;
  }
  function signedIn() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && /^sb-[\w-]+-auth-token$/.test(k) && localStorage.getItem(k)) return true;
      }
    } catch (e) {}
    return false;
  }

  // ── Viewport: let the page extend under the notch, we pad it ourselves ──
  var vp = document.querySelector('meta[name="viewport"]');
  if (vp && !/viewport-fit/.test(vp.content)) vp.content += ', viewport-fit=cover';
  // Android: something wider than the screen would otherwise enlarge the whole
  // layout, and what is fixed at the bottom would leave the screen.
  if (vp && !/minimum-scale/.test(vp.content)) vp.content += ', minimum-scale=1';

  // ── Styles (only under html.swp-app — nothing leaks to the web) ──
  // Android draws under the system bars too; its older WebViews answer 0 to
  // env(), so Capacitor provides the --safe-area-inset-* variables.
  var css =
    'html.swp-app .cookie-banner{display:none!important}' +
    'html.swp-app .navbar-actions .btn-primary{display:none!important}' +
    // Store rules: no price, no upgrade button, no link to the website's
    // checkout inside the app (see _inApp in js/stripe.js).
    'html.swp-app a[href*="pricing.html"]:not(#stat-plan-card),html.swp-app .pricing-section,html.swp-app .cta-download,' +
    'html.swp-app [data-pay-cta]:not([data-pay-cta="boost"]),html.swp-app #sidebar-manage-btn,html.swp-app #sidebar-renewal,html.swp-app #dpProBanner,' +
    'html.swp-app [data-i18n="support_q_billing"],html.swp-app [data-i18n="support_a_billing"],html.swp-app [data-i18n-html="gift_rules_item1"],' +
    'html.swp-app:not(.swp-free-boost) [data-pay-cta="boost"],html.swp-app:not(.swp-free-boost) [onclick*="showBoostPicker"],html.swp-app:not(.swp-pro) #insights-btn{display:none!important}' +
    'html.swp-app #stat-plan-card{pointer-events:none}' +
    'html.swp-native .navbar{padding-top:var(--safe-area-inset-top,env(safe-area-inset-top))}' +
    'html.swp-native .mobile-menu{padding-top:var(--safe-area-inset-top,env(safe-area-inset-top))}' +
    'html.swp-app.swp-tabs body{padding-bottom:calc(66px + var(--safe-area-inset-bottom,env(safe-area-inset-bottom)))}' +
    '.swp-tabbar{position:fixed;left:0;right:0;bottom:0;z-index:1150;background:#fff;border-top:1px solid #EBEBEB;display:flex;justify-content:space-around;align-items:flex-end;padding:6px 4px calc(6px + var(--safe-area-inset-bottom,env(safe-area-inset-bottom)));font-family:Inter,sans-serif;box-shadow:0 -4px 16px rgba(0,0,0,.04)}' +
    '.swp-tab{flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px 0;font-size:10.5px;font-weight:600;color:#9CA3AF;text-decoration:none;-webkit-tap-highlight-color:transparent;min-width:0}' +
    '.swp-tab i{font-size:20px;line-height:1}' +
    '.swp-tab.on{color:#09B1BA}' +
    '.swp-tab-drop{color:#09B1BA}' +
    '.swp-tab-big{width:52px;height:52px;border-radius:26px;background:#09B1BA;color:#fff;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;margin-top:-28px;box-shadow:0 8px 18px rgba(9,177,186,.35);border:4px solid #fff;line-height:1}' +
    '.swp-tab-badge{position:absolute;top:-4px;inset-inline-end:-8px;min-width:16px;height:16px;border-radius:8px;background:#FF4B55;color:#fff;font-size:10px;font-weight:700;display:none;align-items:center;justify-content:center;padding:0 4px}' +
    '.swp-tab .swp-tab-ico{position:relative}' +
    '.swp-back{flex:0 0 auto;width:40px;height:40px;margin-inline-end:2px;margin-inline-start:-8px;border:0;border-radius:20px;background:transparent;color:#171717;font-size:19px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '.swp-back:active{background:#F3F4F6}' +
    'html[dir="rtl"] .swp-back i{transform:scaleX(-1)}' +
    '.swp-offline{position:fixed;inset:0;z-index:9700;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:32px;font-family:Inter,sans-serif}' +
    '.swp-offline .ico{font-size:52px;margin-bottom:14px}' +
    '.swp-offline h2{font:800 20px Poppins,Inter,sans-serif;color:#171717;margin:0 0 8px}' +
    '.swp-offline p{color:#555;font-size:14px;margin:0 0 22px;line-height:1.5}' +
    '.swp-offline button{min-height:46px;padding:12px 28px;border:0;border-radius:12px;background:#09B1BA;color:#fff;font:700 15px Inter,sans-serif;cursor:pointer}';
  var st = document.createElement('style'); st.id = 'swp-app-shell-style'; st.textContent = css; document.head.appendChild(st);

  // ── Tab bar ──
  function renderTabs() {
    if (!showTabs || document.querySelector('.swp-tabbar')) return;
    html.classList.add('swp-tabs');
    var me = signedIn();
    var tabs = [
      { key: 'home',   href: HOME,                                   icon: 'fas fa-house',  i18n: 'tab_home',   label: 'Home',     match: ['index.html', ''] },
      { key: 'market', href: P + 'catalogue.html',                   icon: 'fas fa-store',  i18n: 'tab_market', label: 'Market',   match: ['catalogue.html'] },
      { key: 'drop',   href: me ? P + 'publier.html' : P + 'login.html?redirect=' + encodeURIComponent('/pages/publier.html'), icon: '', i18n: 'tab_drop', label: 'Drop', match: [] },
      { key: 'gifts',  href: P + 'giveaway.html',                    icon: 'fas fa-gift',   i18n: 'tab_gifts',  label: 'Gifts',    match: ['giveaway.html'] },
      { key: 'me',     href: me ? P + 'profile.html' : P + 'login.html', icon: 'far fa-user', i18n: 'my_swaps', label: 'My Swaps', match: ['profile.html', 'login.html'] }
    ];
    var bar = document.createElement('nav');
    bar.className = 'swp-tabbar';
    bar.setAttribute('aria-label', 'Swappo');
    bar.innerHTML = tabs.map(function (tb) {
      var on = tb.match.indexOf(page) !== -1 ? ' on' : '';
      var ico = tb.key === 'drop'
        ? '<span class="swp-tab-big" aria-hidden="true">+</span>'
        : '<span class="swp-tab-ico"><i class="' + tb.icon + '" aria-hidden="true"></i><span class="swp-tab-badge" data-tab-badge="' + tb.key + '"></span></span>';
      return '<a class="swp-tab' + (tb.key === 'drop' ? ' swp-tab-drop' : '') + on + '" href="' + tb.href + '" data-tab="' + tb.key + '"' + (on ? ' aria-current="page"' : '') + '>' +
        ico + '<span data-i18n="' + tb.i18n + '">' + tr(tb.i18n, tb.label) + '</span></a>';
    }).join('');
    document.body.appendChild(bar);
  }

  // ── Back button on full-screen pages (no tab bar there) ──
  // The webview has no browser chrome and no swipe-back: without this, a
  // member on a listing, a chat or the publish form has no way back.
  function renderBack() {
    if (showTabs || document.querySelector('.swp-back')) return;
    var host = document.querySelector('.navbar-inner') || document.querySelector('.navbar .container') || document.querySelector('.navbar');
    if (!host) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swp-back';
    btn.setAttribute('aria-label', tr('app_back', 'Back'));
    btn.innerHTML = '<i class="fas fa-chevron-left" aria-hidden="true"></i>';
    btn.addEventListener('click', function () {
      var sameSite = false;
      try { sameSite = !!document.referrer && new URL(document.referrer).host.replace(/^www\./, '') === location.host.replace(/^www\./, ''); } catch (e) {}
      if (sameSite && history.length > 1) history.back();
      else location.href = (page === 'product.html') ? P + 'catalogue.html' : HOME;
    });
    host.insertBefore(btn, host.firstChild);
  }

  // ── Offline screen ──
  var offlineEl = null;
  function showOffline() {
    if (offlineEl) return;
    offlineEl = document.createElement('div');
    offlineEl.className = 'swp-offline';
    offlineEl.setAttribute('role', 'alert');
    offlineEl.innerHTML = '<div class="ico" aria-hidden="true">📡</div>' +
      '<h2>' + tr('app_offline_title', 'No connection') + '</h2>' +
      '<p>' + tr('app_offline_text', 'Check your internet connection and try again.') + '</p>' +
      '<button type="button">' + tr('app_retry', 'Retry') + '</button>';
    offlineEl.querySelector('button').addEventListener('click', function () {
      if (navigator.onLine) { hideOffline(); location.reload(); }
    });
    document.body.appendChild(offlineEl);
  }
  function hideOffline() { if (offlineEl) { offlineEl.remove(); offlineEl = null; } }
  window.addEventListener('offline', showOffline);
  window.addEventListener('online', hideOffline);

  // ── Native plugins (present only in the app) ──
  function wireNative() {
    if (!native || !cap.Plugins) return;
    try {
      var sb = cap.Plugins.StatusBar;
      if (sb) {
        if (sb.setStyle) sb.setStyle({ style: 'LIGHT' }).catch(function () {});       // dark icons on the white header
        if (sb.setBackgroundColor && platform === 'android') sb.setBackgroundColor({ color: '#FFFFFF' }).catch(function () {});
      }
    } catch (e) {}
    try {
      var app = cap.Plugins.App;
      if (app && app.addListener) {
        app.addListener('backButton', function (ev) {
          var atRoot = page === 'index.html' || page === '';
          if (ev && ev.canGoBack && !atRoot) history.back();
          else if (atRoot && app.exitApp) app.exitApp();
          else location.href = HOME;
        });
      }
    } catch (e) {}
  }

  // ?appdebug=1 — a small readout of what the native bridge exposes on this
  // page. Used by the simulator screenshots (.github/workflows/ios-simulator.yml).
  function renderDebug() {
    var on = false;
    try { on = new URLSearchParams(location.search).get('appdebug') === '1'; } catch (e) {}
    if (!on) return;
    setTimeout(_renderDebug, 1500);     // after the viewport-fit change has been applied
  }
  function _renderDebug() {
    var probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);visibility:hidden';
    document.body.appendChild(probe);
    var cs = getComputedStyle(probe);
    var plugins = cap && cap.Plugins ? Object.keys(cap.Plugins) : [];
    var headers = cap && cap.PluginHeaders ? cap.PluginHeaders.map(function (h) { return h.name; }) : [];
    var lines = [
      'native=' + native + ' platform=' + platform + ' sim=' + sim,
      'Capacitor=' + (cap ? 'yes' : 'NO') + ' nativePromise=' + (cap && typeof cap.nativePromise),
      'Plugins(' + plugins.length + ')=' + plugins.join(','),
      'Headers(' + headers.length + ')=' + headers.join(','),
      'safe-area top=' + cs.paddingTop + ' bottom=' + cs.paddingBottom,
      'viewport=' + window.innerWidth + 'x' + window.innerHeight + ' dpr=' + window.devicePixelRatio,
      'host=' + location.host + ' sw=' + (navigator.serviceWorker && navigator.serviceWorker.controller ? 'on' : 'off') + ' geo=' + (window.__swpGeoShim || 'web')
    ];
    probe.remove();
    var box = document.createElement('pre');
    box.id = 'swp-appdebug';
    box.style.cssText = 'position:fixed;left:8px;right:8px;top:calc(env(safe-area-inset-top) + 70px);z-index:9800;margin:0;background:rgba(17,17,17,.92);color:#7CFFB2;font:11px/1.45 ui-monospace,Menlo,monospace;padding:10px 12px;border-radius:10px;white-space:pre-wrap;word-break:break-all';
    box.textContent = lines.join('\n');
    document.body.appendChild(box);
  }

  // The Boost button only shows to someone who has a boost to use for free.
  function checkFreeBoost(tries) {
    if (!signedIn()) return;
    var pay = window.SwappoPayment;
    if (!pay || !pay.freeBoostLeft || !(window.SwappoAuth && SwappoAuth.isReady && SwappoAuth.isReady())) {
      if (tries > 0 && document.querySelector('script[src*="stripe.js"]')) setTimeout(checkFreeBoost, 250, tries - 1);
      return;
    }
    pay.freeBoostLeft().then(function (yes) { html.classList.toggle('swp-free-boost', yes); }, function () {});
  }

  document.addEventListener('swappo:pro-status', function (e) { html.classList.toggle('swp-pro', !!(e.detail && e.detail.pro)); });

  function init() {
    checkFreeBoost(40);
    renderTabs();
    renderBack();
    if (!navigator.onLine) showOffline();
    wireNative();
    renderDebug();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.SwappoAppShell = { native: native, platform: platform, simulated: sim && !native, tabs: showTabs };
})();
