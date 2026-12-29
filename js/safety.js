/* ============================================
   Swappo — report & block
   One modal for "Report" (listing or member) and one for "Block", saved in
   Supabase: table reports, functions block_user / unblock_user /
   my_blocked_members (migration 059). Required by App Store guideline 1.2.

   window.SwappoSafety
     .report({ itemId, userId })    itemId → the listing is reported and userId
                                    (its owner) can be blocked in the same step
     .block(userId)                 confirmation, then block
     .renderBlockedList(hostEl)     "Blocked members" list in Settings
   ============================================ */
(function () {
  'use strict';
  if (window.SwappoSafety) return;

  function tr(k, f) { var v = (typeof window.t === 'function') ? window.t(k) : ''; return (v && v !== k) ? v : f; }
  function toast(m, type) { if (window.Toast && Toast.show) Toast.show(m, type || 'info'); }
  async function uid() {
    var u = window.SwappoAuth && SwappoAuth.getFastUser ? SwappoAuth.getFastUser() : null;
    if (u && u.id) return u.id;
    try { var s = await window.db.auth.getSession(); return s.data.session ? s.data.session.user.id : null; } catch (e) { return null; }
  }
  async function requireUser() {
    var id = window.db ? await uid() : null;
    if (!id) location.href = 'login.html?redirect=' + encodeURIComponent(location.pathname + location.search);
    return id;
  }

  var BTN = 'width:100%;min-height:46px;padding:12px;border:0;border-radius:12px;font:700 15px Inter,sans-serif;cursor:pointer;';
  function modal(title, bodyHtml) {
    var o = document.createElement('div');
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', title);
    o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9500;display:flex;align-items:center;justify-content:center;padding:20px;';
    o.innerHTML = '<div style="background:#fff;border-radius:20px;padding:24px;max-width:420px;width:100%;max-height:86vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.25);font-family:Inter,sans-serif;">' +
      '<h3 style="margin:0 0 14px;font-size:19px;font-weight:800;color:#171717;"></h3>' + bodyHtml +
      '<button type="button" data-close style="' + BTN + 'background:transparent;color:#555;margin-top:6px;">' + tr('avatar_modal_cancel', 'Cancel') + '</button></div>';
    o.querySelector('h3').textContent = title;
    function close() { o.remove(); document.removeEventListener('keydown', esc); }
    function esc(e) { if (e.key === 'Escape') close(); }
    o.addEventListener('click', function (e) { if (e.target === o || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', esc);
    document.body.appendChild(o);
    return { el: o, close: close };
  }

  var REASONS = [
    ['fake', 'Fake listing or profile'], ['scam', 'Scam or fraud'], ['inappropriate', 'Offensive or inappropriate content'],
    ['harassment', 'Harassment or threats'], ['counterfeit', 'Counterfeit'], ['banned', 'Forbidden item'], ['other', 'Other']
  ];

  async function doBlock(userId) {
    var r = await window.db.rpc('block_user', { p_user_id: userId });
    if (r.error) throw r.error;
  }

  async function report(opts) {
    opts = opts || {};
    var me = await requireUser();
    if (!me) return;
    var canBlock = !!opts.userId && opts.userId !== me;
    var m = modal(tr('safety_report_title', 'Why are you reporting this?'),
      '<form>' + REASONS.map(function (r) {
        return '<label style="display:flex;align-items:center;gap:10px;min-height:44px;font-size:15px;color:#171717;cursor:pointer;">' +
          '<input type="radio" name="reason" value="' + r[0] + '" required style="width:18px;height:18px;accent-color:#09B1BA;"> ' + tr('safety_reason_' + r[0], r[1]) + '</label>';
      }).join('') +
      '<textarea name="details" maxlength="1000" rows="3" placeholder="' + tr('safety_details_ph', 'Add details (optional)') + '" style="width:100%;box-sizing:border-box;margin:8px 0;padding:10px 12px;border:1px solid #EBEBEB;border-radius:10px;font:400 16px Inter,sans-serif;"></textarea>' +
      (canBlock ? '<label style="display:flex;align-items:center;gap:10px;min-height:44px;font-size:14px;color:#555;cursor:pointer;"><input type="checkbox" name="block" style="width:18px;height:18px;accent-color:#09B1BA;"> ' + tr('safety_also_block', 'Also block this member') + '</label>' : '') +
      '<button type="submit" style="' + BTN + 'background:#FF4B55;color:#fff;margin-top:8px;">' + tr('safety_send', 'Send report') + '</button></form>');
    var form = m.el.querySelector('form');
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type=submit]'); btn.disabled = true;
      var row = { reporter_id: me, reason: form.reason.value, details: form.details.value.trim() };
      if (opts.itemId) row.target_item = opts.itemId; else row.target_user = opts.userId;
      try {
        var r = await window.db.from('reports').insert(row);
        if (r.error) throw r.error;
        if (form.block && form.block.checked) {
          await doBlock(opts.userId);
          toast(tr('safety_blocked', 'Member blocked. You will no longer see their listings, and they can no longer contact you.'), 'success');
          setTimeout(function () { location.href = 'catalogue.html'; }, 1500);
        }
        m.close();
        toast(tr('safety_report_sent', 'Thank you. Our team will review your report.'), 'success');
      } catch (err) {
        console.error('[safety.report]', err);
        btn.disabled = false;
        toast(tr('safety_error', 'It did not work. Try again, or write to contact@swappo.ae.'), 'error');
      }
    });
  }

  async function block(userId) {
    var me = await requireUser();
    if (!me || !userId || userId === me) return;
    var m = modal(tr('safety_block_title', 'Block this member?'),
      '<p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#555;">' + tr('safety_block_text', 'You will no longer see their listings. Neither of you can send the other an offer or a message, and pending offers between you are cancelled. You can undo this in Settings.') + '</p>' +
      '<button type="button" data-yes style="' + BTN + 'background:#FF4B55;color:#fff;">' + tr('profile_public_block', 'Block') + '</button>');
    m.el.querySelector('[data-yes]').addEventListener('click', async function () {
      this.disabled = true;
      try {
        await doBlock(userId);
        m.close();
        toast(tr('safety_blocked', 'Member blocked. You will no longer see their listings, and they can no longer contact you.'), 'success');
        setTimeout(function () { location.href = 'catalogue.html'; }, 1500);
      } catch (err) {
        console.error('[safety.block]', err);
        this.disabled = false;
        toast(tr('safety_error', 'It did not work. Try again, or write to contact@swappo.ae.'), 'error');
      }
    });
  }

  async function renderBlockedList(host) {
    if (!host || !window.db || !(await uid())) return;
    var r = await window.db.rpc('my_blocked_members');
    if (r.error) return;                       // section stays hidden
    host.textContent = '';
    (r.data || []).forEach(function (b) {
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #F3F4F6;font-size:14px;';
      var name = document.createElement('span');
      // Anonymity rule: hashed label, never the username.
      name.textContent = window.SwappoIdentityCard && SwappoIdentityCard.hashLabel ? SwappoIdentityCard.hashLabel(b.id) : 'Swapper';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = 'min-height:40px;padding:8px 14px;border:1px solid #EBEBEB;border-radius:10px;background:#fff;font:600 13px Inter,sans-serif;cursor:pointer;';
      btn.textContent = tr('safety_unblock', 'Unblock');
      btn.addEventListener('click', async function () {
        btn.disabled = true;
        var u = await window.db.rpc('unblock_user', { p_user_id: b.id });
        if (u.error) { btn.disabled = false; toast(tr('safety_error', 'It did not work. Try again, or write to contact@swappo.ae.'), 'error'); return; }
        toast(tr('safety_unblocked', 'Member unblocked.'), 'success');
        renderBlockedList(host);
      });
      row.appendChild(name); row.appendChild(btn); host.appendChild(row);
    });
    var section = host.closest('.settings-section');
    if (section) section.hidden = !(r.data && r.data.length);
  }

  window.SwappoSafety = { report: report, block: block, renderBlockedList: renderBlockedList };
})();
