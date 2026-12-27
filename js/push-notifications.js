/* ============================================
   Swappo — Push notifications (Capacitor native bridge)
   Vanilla wrapper around window.Capacitor.Plugins.PushNotifications.
   On the web there is no Capacitor, this script is a no-op.
   On iOS / Android a signed-in member is asked once for notification
   permission; on grant we register, receive an APNs/FCM token, and
   upsert it into Supabase public.push_tokens (migration 025) so the
   push-fanout worker can dispatch notifs on new offers / messages /
   accepted swaps.

   Loading order: requires platform.js + supabase.js to be parsed
   first (we read window.Swappo, window.SwappoAuth, window.db).
   ============================================ */
(function () {
  // Web — nothing to do. PushNotifications plugin is native-only.
  if (!window.Swappo || !window.Swappo.isNative) return;
  if (window.__SwappoPushInited) return;
  window.__SwappoPushInited = true;

  var Plugins = (window.Capacitor && window.Capacitor.Plugins) || {};
  var PushNotifications = Plugins.PushNotifications;
  if (!PushNotifications) {
    console.warn('[push] PushNotifications plugin not registered — install @capacitor/push-notifications and rebuild.');
    return;
  }
  // An Android build without google-services.json crashes on register():
  // MainActivity says whether Firebase is there.
  if (window.Swappo.platform === 'android' && !(window.SwappoAndroid && window.SwappoAndroid.hasPush())) return;

  // ---- Token persistence -----------------------------------------------
  async function _persistToken(tokenValue) {
    if (!window.db || !tokenValue) return;
    var fastUser = (window.SwappoAuth && window.SwappoAuth.getFastUser)
      ? window.SwappoAuth.getFastUser()
      : null;
    // Fall back to async if the JWT isn't in storage yet (very first
    // launch right after signup → token might land before login).
    if (!fastUser) {
      try {
        var sess = await window.db.auth.getSession();
        fastUser = sess && sess.data && sess.data.session ? sess.data.session.user : null;
      } catch (e) { /* keep going */ }
    }
    if (!fastUser || !fastUser.id) return;
    try {
      // Moves the device to this member if someone else used it before (migration 059).
      var res = await window.db.rpc('register_push_token', { p_token: tokenValue, p_platform: window.Swappo.platform });
      if (res.error) throw res.error;
      // Read by SwappoAuth.signOut() to detach the device.
      localStorage.setItem('swp_push_token', tokenValue);
    } catch (err) {
      console.warn('[push.persist] failed:', err && err.message);
    }
  }

  // ---- Deep-link routing -----------------------------------------------
  // Maps the notification payload {type, ...} to the in-app URL the user
  // expects to land on when they tap the system notification.
  function _routeForPayload(data) {
    data = data || {};
    // The notification carries the same link as the bell (site pages only).
    if (/^\/pages\/[\w-]+\.html/.test(data.url || '')) return data.url;
    var convId = data.conversation_id || '';
    switch (data.type) {
      case 'new_message':
      case 'chat':
      case 'swap_accepted':
        return '/pages/chat.html' + (convId ? ('?conv=' + encodeURIComponent(convId)) : '');
      case 'offer_received':
      case 'swap_proposed':
      case 'gift_claimed':
      case 'counter_offer':
        return '/pages/profile.html?tab=swap-dashboard&sub=received';
      case 'badge_earned':
        return '/pages/profile.html#badges';
      case 'boost_expiring':
        return '/pages/profile.html?tab=my-items';
      default:
        return '/pages/profile.html';
    }
  }

  // ---- Init ------------------------------------------------------------
  // The system prompt is shown only once a member is signed in: before that
  // there is nobody to attach the device to, and a prompt on the very first
  // screen is the one people refuse (and Apple's reviewers dislike).
  async function _signedInUser() {
    var u = (window.SwappoAuth && window.SwappoAuth.getFastUser) ? window.SwappoAuth.getFastUser() : null;
    if (u && u.id) return u;
    try {
      var sess = await window.db.auth.getSession();
      return sess && sess.data && sess.data.session ? sess.data.session.user : null;
    } catch (e) { return null; }
  }
  async function _registerIfSignedIn() {
    try {
      if (!(await _signedInUser())) return;
      var perm = await PushNotifications.checkPermissions();
      if (perm.receive !== 'granted') {
        // Asked once per install; if the member refused earlier,
        // requestPermissions returns the same status without re-prompting.
        var req = await PushNotifications.requestPermissions();
        if (req.receive !== 'granted') return;
      }
      await PushNotifications.register();
    } catch (err) {
      console.warn('[push.register]', err && err.message);
    }
  }

  async function init() {
    if (window.Swappo.platform === 'android' && PushNotifications.createChannel) {
      PushNotifications.createChannel({ id: 'swappo', name: 'Swappo', importance: 4, visibility: 0 }).catch(function () {});
    }
    // The app is open: clear the banners and the number on the icon.
    PushNotifications.removeAllDeliveredNotifications().catch(function () {});

    PushNotifications.addListener('registration', function (token) {
      _persistToken(token && token.value);
    });

    PushNotifications.addListener('registrationError', function (err) {
      console.warn('[push.registrationError]', err && err.error);
    });

    // Foreground notification — show a Swappo toast since iOS suppresses
    // the system banner when the app is open.
    PushNotifications.addListener('pushNotificationReceived', function (notification) {
      try {
        if (window.Toast && (notification.title || notification.body)) {
          window.Toast.show(notification.title || notification.body, 'info');
        }
      } catch (e) { /* quiet */ }
    });

    // User tapped the system notification → deep-link into the right page.
    PushNotifications.addListener('pushNotificationActionPerformed', function (action) {
      var dest = _routeForPayload(action && action.notification && action.notification.data);
      if (dest) window.location.href = dest;
    });

    // Re-register the token on auth changes so a sign-in on a fresh
    // install attaches the device to the new user immediately.
    if (window.db && window.db.auth && window.db.auth.onAuthStateChange) {
      window.db.auth.onAuthStateChange(function (event) {
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') _registerIfSignedIn();
      });
    }

    _registerIfSignedIn();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
