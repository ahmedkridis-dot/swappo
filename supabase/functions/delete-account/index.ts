// ============================================================
//  Supabase Edge Function — delete-account
//  "Delete my account" (profile → Settings). Erases the caller's account:
//    1. cancels Pro on Stripe, so a deleted account is never billed again;
//    2. delete_member_account() — profile, listings, deals, chats, sign-in,
//       in one database transaction (migration 057);
//    3. deletes the member's photo folder in Storage.
//
//  Any failure in 1 or 2 stops there with an error: the account is intact
//  and the member can try again. If 3 fails the account is already gone, so
//  the folder stays listed in account_deletions and is retried every hour
//  (cron → { sweep: true }).
//
//  Body:
//    { confirm: 'DELETE' }  + the member's session   → delete the caller
//    { sweep: true }                                 → retry pending folders
//  sweep needs no session: it only touches folders of accounts that
//  delete_member_account() has already erased.
//
//  Env (auto unless noted):
//    SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY
//    STRIPE_SECRET_KEY      same secret as stripe-checkout
//
//  Deploy (the function checks the session itself; the cron has none):
//    supabase functions deploy delete-account --no-verify-jwt
// ============================================================

// deno-lint-ignore-file no-explicit-any
import { createClient } from 'npm:@supabase/supabase-js@2.39.0';
import Stripe from 'npm:stripe@14.25.0';

const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
const SUPABASE_URL      = Deno.env.get('SUPABASE_URL') ?? '';
const ANON_KEY          = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE_KEY       = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const BUCKET            = 'item-photos';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

// ── 1. Billing ────────────────────────────────────────────
async function stopBilling(customerId: string) {
  if (!STRIPE_SECRET_KEY) throw new Error('Stripe not configured');
  const stripe = new Stripe(STRIPE_SECRET_KEY, {
    apiVersion: '2023-10-16',
    httpClient: Stripe.createFetchHttpClient(),
  });
  try {
    // A payment page still open in another tab could start a new subscription.
    for await (const s of stripe.checkout.sessions.list({ customer: customerId, status: 'open' })) {
      await stripe.checkout.sessions.expire(s.id);
    }
    for await (const sub of stripe.subscriptions.list({ customer: customerId, status: 'all' })) {
      if (!['canceled', 'incomplete_expired'].includes(sub.status)) await stripe.subscriptions.cancel(sub.id);
    }
  } catch (e: any) {
    if (e?.code === 'resource_missing' && e?.param === 'customer') return; // unknown customer: nothing to cancel
    throw e;
  }
}

// ── 3. Photos ─────────────────────────────────────────────
async function emptyFolder(admin: any, folder: string) {
  const bucket = admin.storage.from(BUCKET);
  while (true) {
    const { data, error } = await bucket.list(folder, { limit: 500 });
    if (error) throw error;
    if (!data?.length) return;
    for (const dir of data.filter((f: any) => !f.id)) await emptyFolder(admin, `${folder}/${dir.name}`);
    const files = data.filter((f: any) => f.id).map((f: any) => `${folder}/${f.name}`);
    if (!files.length) return;
    const { data: removed, error: rmErr } = await bucket.remove(files);
    if (rmErr) throw rmErr;
    if (!removed?.length) throw new Error('Storage removed nothing'); // never loop forever
  }
}

async function purgeFiles(admin: any, userId: string) {
  await emptyFolder(admin, userId);
  const { error } = await admin.from('account_deletions')
    .update({ files_purged_at: new Date().toISOString() }).eq('user_id', userId);
  if (error) throw error;
}

async function sweep(admin: any) {
  const { data, error } = await admin.from('account_deletions')
    .select('user_id').is('files_purged_at', null).order('deleted_at').limit(20);
  if (error) throw error;
  let purged = 0;
  for (const row of data ?? []) {
    try { await purgeFiles(admin, row.user_id); purged++; }
    catch (e: any) { console.error('[delete-account] sweep', row.user_id, e?.message ?? e); }
  }
  return purged;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST')    return json({ error: 'Method not allowed' }, 405);

  let body: any = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, noSession);

  try {
    if (body?.sweep === true) return json({ purged: await sweep(admin) });

    // ── Who is calling? Never trust an id from the body. ──
    const authHeader = req.headers.get('Authorization') ?? '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!jwt) return json({ error: 'not_signed_in' }, 401);
    const { data: { user }, error: userErr } =
      await createClient(SUPABASE_URL, ANON_KEY, noSession).auth.getUser(jwt);
    if (userErr || !user) return json({ error: 'not_signed_in' }, 401);
    if (body?.confirm !== 'DELETE') return json({ error: 'confirmation_required' }, 400);

    const { data: row, error: rowErr } = await admin.from('users')
      .select('stripe_customer_id').eq('id', user.id).maybeSingle();
    if (rowErr) throw rowErr;
    if (row?.stripe_customer_id) await stopBilling(row.stripe_customer_id as string);

    const { error: delErr } = await admin.rpc('delete_member_account', { p_uid: user.id });
    if (delErr) throw delErr;

    try { await purgeFiles(admin, user.id); }
    catch (e: any) { console.error('[delete-account] photos left for the hourly retry', user.id, e?.message ?? e); }

    return json({ success: true });
  } catch (e: any) {
    console.error('[delete-account]', e?.message ?? e);
    return json({ error: 'delete_failed' }, 500);
  }
});
