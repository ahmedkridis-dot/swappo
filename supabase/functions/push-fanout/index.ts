// ============================================================
//  Supabase Edge Function — push-fanout
//  Sends one notification to every phone of its recipient:
//  iPhone through Apple (APNs), Android through Firebase (FCM v1).
//  Called by the notifications INSERT trigger (migration 060), like
//  send-swap-email. A platform whose secrets are missing is skipped.
//
//  Secrets (supabase secrets set …):
//    APNS_KEY_ID, APNS_TEAM_ID   — from the Apple Developer account
//    APNS_PRIVATE_KEY            — content of the AuthKey_XXXX.p8 file
//    FCM_SERVICE_ACCOUNT         — content of the Firebase service-account JSON
//  Deploy: supabase functions deploy push-fanout --no-verify-jwt
// ============================================================

// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';

const env = (k: string) => Deno.env.get(k) ?? '';
const BUNDLE_ID = 'ae.swappo.app';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const b64url = (d: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof d === 'string' ? new TextEncoder().encode(d) : new Uint8Array(d as ArrayBuffer);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export async function signJwt(alg: 'ES256' | 'RS256', pem: string, header: object, claims: object): Promise<string> {
  const der = Uint8Array.from(
    atob(pem.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s/g, '')),
    (c) => c.charCodeAt(0),
  );
  const params: any = alg === 'ES256'
    ? { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' }
    : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('pkcs8', der, params, false, ['sign']);
  const data = `${b64url(JSON.stringify({ alg, typ: 'JWT', ...header }))}.${b64url(JSON.stringify(claims))}`;
  return `${data}.${b64url(await crypto.subtle.sign(params, key, new TextEncoder().encode(data)))}`;
}

type Msg = { id: string; title: string; body: string; badge: number; data: Record<string, string> };
type Result = 'sent' | 'dead' | 'failed';

// ── Apple ─────────────────────────────────────────────────
let apnsJwt = { token: '', at: 0 };          // Apple wants the same token reused for 20 to 60 minutes
async function sendApns(token: string, m: Msg): Promise<Result> {
  if (Date.now() - apnsJwt.at > 40 * 60_000) {
    const iat = Math.floor(Date.now() / 1000);
    apnsJwt = {
      token: await signJwt('ES256', env('APNS_PRIVATE_KEY'), { kid: env('APNS_KEY_ID') }, { iss: env('APNS_TEAM_ID'), iat }),
      at: Date.now(),
    };
  }
  // TestFlight and App Store tokens are "production"; an app launched from
  // Xcode has a sandbox token, which production answers with BadDeviceToken.
  for (const host of ['api.push.apple.com', 'api.sandbox.push.apple.com']) {
    const r = await fetch(`https://${host}/3/device/${token}`, {
      method: 'POST',
      headers: {
        authorization: `bearer ${apnsJwt.token}`,
        'apns-topic': BUNDLE_ID,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'apns-collapse-id': m.id,
      },
      body: JSON.stringify({ aps: { alert: { title: m.title, body: m.body }, sound: 'default', badge: m.badge }, ...m.data }),
    });
    if (r.ok) { await r.body?.cancel(); return 'sent'; }
    const reason = (await r.json().catch(() => ({})))?.reason ?? '';
    if (r.status === 410) return 'dead';
    if (reason === 'BadDeviceToken') continue;
    console.error('[push-fanout] apns', r.status, reason);
    return 'failed';
  }
  return 'dead';
}

// ── Google ────────────────────────────────────────────────
let fcmAuth = { token: '', until: 0 };
async function sendFcm(token: string, m: Msg): Promise<Result> {
  const sa = JSON.parse(env('FCM_SERVICE_ACCOUNT'));
  if (Date.now() > fcmAuth.until) {
    const iat = Math.floor(Date.now() / 1000);
    const assertion = await signJwt('RS256', sa.private_key, {}, {
      iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600,
    });
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    const j = await r.json();
    if (!r.ok) { console.error('[push-fanout] google auth', r.status, j?.error); return 'failed'; }
    fcmAuth = { token: j.access_token, until: Date.now() + 50 * 60_000 };
  }
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${fcmAuth.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: m.title, body: m.body },
        data: m.data,
        android: { priority: 'HIGH', notification: { channel_id: 'swappo', tag: m.id } },
      },
    }),
  });
  if (r.ok) { await r.body?.cancel(); return 'sent'; }
  const text = await r.text();
  if (/UNREGISTERED/.test(text)) return 'dead';
  console.error('[push-fanout] fcm', r.status, text.slice(0, 300));
  return 'failed';
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const id = (await req.json().catch(() => ({})))?.notification_id;
  if (!id) return json({ error: 'missing_notification_id' }, 400);

  const canApple = !!(env('APNS_KEY_ID') && env('APNS_TEAM_ID') && env('APNS_PRIVATE_KEY'));
  const canGoogle = !!env('FCM_SERVICE_ACCOUNT');
  if (!canApple && !canGoogle) return json({ skipped: 'not_configured' });

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: claimed, error: claimErr } = await db.rpc('claim_notification_push', { p_notification_id: id });
  if (claimErr) return json({ error: 'claim_failed' }, 500);
  if (claimed !== true) return json({ skipped: 'already_pushed_or_old' });

  const { data: n } = await db.from('notifications').select('id,user_id,kind,title,message,url,payload').eq('id', id).maybeSingle();
  if (!n) return json({ error: 'not_found' }, 404);
  const [{ data: tokens }, { count }] = await Promise.all([
    db.from('push_tokens').select('id,token,platform').eq('user_id', n.user_id),
    db.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', n.user_id).is('read_at', null),
  ]);

  const p = (n.payload ?? {}) as Record<string, unknown>;
  const msg: Msg = {
    id: n.id,
    title: n.title || 'Swappo',
    body: n.message || '',
    badge: count ?? 1,
    data: { type: String(n.kind ?? ''), url: String(n.url ?? ''), conversation_id: String(p.conversation_id ?? '') },
  };
  const tally: Record<Result | 'skipped', number> = { sent: 0, dead: 0, failed: 0, skipped: 0 };
  await Promise.all((tokens ?? []).map(async (t: any) => {
    const ios = t.platform === 'ios';
    if (ios ? !canApple : !canGoogle || t.platform !== 'android') { tally.skipped++; return; }
    let r: Result = 'failed';
    try { r = ios ? await sendApns(t.token, msg) : await sendFcm(t.token, msg); }
    catch (e) { console.error('[push-fanout]', t.platform, (e as Error).message); }
    tally[r]++;
    if (r === 'dead') await db.from('push_tokens').delete().eq('id', t.id);
  }));
  return json({ ok: true, ...tally });
});
