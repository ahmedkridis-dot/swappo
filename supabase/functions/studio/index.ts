// ============================================================
//  Supabase Edge Function — studio
//  Swappo Studio: personalised films sold by Swappo (Swappo revenue,
//  never money between members — CLAUDE.md rule #3).
//
//  Parents have no account: an order is opened with the secret token of its
//  link. So this function is deployed WITHOUT JWT and checks everything itself:
//    supabase functions deploy studio --no-verify-jwt
//
//  POST { action, … }
//    checkout       { films[], length, uhd, frame, kid, age, tel, lang, total } → { url }
//    order          { token }                       → what the parent sees
//    photo-urls     { token, consent, types[] }     → signed upload links
//    photos-done    { token }
//    photos-delete  { token }
//    character      { token, ok, note }             → approve or ask for a change
//    film-switch    { token, code, enabled }
//    film           { code }                        → public page of a QR code
//    mail           { id }                          → called by the database trigger
//  Stripe calls the same address with its signature header:
//    events checkout.session.completed, checkout.session.async_payment_succeeded,
//           checkout.session.expired, charge.refunded
//
//  Secrets:
//    STUDIO_OPEN             '1' allows real payments. Without it, only a test key works.
//    STUDIO_STRIPE_KEY       optional; falls back to STRIPE_SECRET_KEY (shared with Pro / boosts)
//    STUDIO_WEBHOOK_SECRET   signing secret of the Studio endpoint in Stripe
//    SITE_URL, RESEND_API_KEY, RESEND_FROM   already set for the marketplace
//
//  Prices: js/studio-catalog.js, the same file as the pages.
// ============================================================

// deno-lint-ignore-file no-explicit-any
import { createClient } from 'npm:@supabase/supabase-js@2.39.0';
import Stripe from 'npm:stripe@14.25.0';
import '../../../js/studio-catalog.js';
import { mailFor, teamMailFor } from './mails.ts';

const CATALOG = (globalThis as any).STUDIO_CATALOG;
const env = (k: string) => Deno.env.get(k) ?? '';

const STRIPE_KEY     = env('STUDIO_STRIPE_KEY') || env('STRIPE_SECRET_KEY');
const LIVE           = !/^(sk|rk)_test_/.test(STRIPE_KEY);
const OPEN           = env('STUDIO_OPEN') === '1';
const SITE_URL       = (env('SITE_URL') || 'https://www.swappo.ae').replace(/\/+$/, '');
const PREVIEW_ORIGIN = /^https:\/\/swappo-[a-z0-9-]+-ahmedkridis-dots-projects\.vercel\.app$/;
const LANGS          = ['en', 'fr', 'ar', 'ur', 'ru'];
const STRIPE_LOCALE: Record<string, any> = { en: 'en', fr: 'fr', ru: 'ru' };   // no Arabic or Urdu on Checkout
const CONSENT_VERSION = '2027-01';
const MIN_PHOTOS = 3, MAX_PHOTOS = 5;
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' };

const stripe = new Stripe(STRIPE_KEY || 'sk_test_missing', { apiVersion: '2023-10-16', httpClient: Stripe.createFetchHttpClient() });
const cryptoProvider = Stripe.createSubtleCryptoProvider();
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
  global: { fetch: (i: any, o?: any) => fetch(i, o) },
});
const photos = () => db.storage.from('studio-photos');
const media  = () => db.storage.from('studio-media');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
class Refused extends Error { constructor(public code: string, public status = 400) { super(code); } }
const must = <T>({ data, error }: { data: T; error: any }): T => { if (error) throw error; return data; };

const hex = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
// 12 characters out of 32 (60 bits): short enough for a small QR code, far too many to guess.
const filmCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join('');

// ── Orders ────────────────────────────────────────────────
async function orderBy(token: unknown) {
  if (typeof token !== 'string' || !/^[0-9a-f]{48}$/.test(token)) throw new Refused('not_found', 404);
  const row: any = must(await db.from('studio_orders').select('*').eq('token', token).maybeSingle());
  if (!row) throw new Refused('not_found', 404);
  return row;
}
const filmsOf = async (id: string): Promise<any[]> =>
  must(await db.from('studio_films').select('film, code, video_path, enabled').eq('order_id', id).order('created_at')) as any[];
// Moves an order on only if it is still where we think it is; null otherwise.
async function move(id: string, from: string[], patch: Record<string, unknown>) {
  return must(await db.from('studio_orders').update(patch).eq('id', id).in('status', from).select('id').maybeSingle());
}

async function markPaid(session: any) {
  const id = session.metadata?.order_id;
  if (session.metadata?.kind !== 'studio' || !id || session.payment_status !== 'paid') return;
  const ship = session.shipping_details ?? session.collected_information?.shipping_details ?? null;
  await move(id, ['pending', 'expired'], {
    status: 'paid',
    paid_at: new Date().toISOString(),
    email: session.customer_details?.email ?? null,
    shipping: ship,
    stripe_payment_intent: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null,
  });
}

async function checkout(b: any) {
  if (!STRIPE_KEY) throw new Refused('not_configured', 503);
  if (LIVE && !OPEN) throw new Refused('closed', 503);

  const kid = String(b.kid ?? '').trim(), age = Number(b.age), tel = String(b.tel ?? '').replace(/\D/g, '');
  const order = { films: b.films, length: b.length, uhd: b.uhd === true, frame: b.frame === true };
  const total = CATALOG.total(order);
  if (total === null) throw new Refused('bad_order');
  // Only finished films are sold (js/studio-catalog.js, ready: true).
  if (!order.films.every((id: string) => CATALOG.orderable(id, !LIVE))) throw new Refused('not_ready', 409);
  if (!kid || [...kid].length > 14 || !Number.isInteger(age) || age < 3 || age > 12 || !/^\d{9,15}$/.test(tel)) throw new Refused('bad_child');
  if (total !== b.total) throw new Refused('price_changed', 409);
  const lang = LANGS.includes(b.lang) ? b.lang : 'en';

  const since = new Date(Date.now() - 3600_000).toISOString();
  const recent = must(await db.from('studio_orders').select('id').eq('tel', tel).gte('created_at', since).limit(8)) as any[];
  if (recent.length >= 8) throw new Refused('too_many', 429);

  const token = hex(24);
  const row: any = must(await db.from('studio_orders').insert({
    token, length: order.length, with_4k: order.uhd, with_frame: order.frame, kid_name: kid, kid_age: age, tel, lang, amount_aed: total, livemode: LIVE,
  }).select('id').single());
  must(await db.from('studio_films').insert(order.films.map((film: string) => ({ order_id: row.id, film, code: filmCode() }))));

  const len = CATALOG.lengths.find((l: any) => l.id === order.length);
  const n = order.films.length;
  // Test payments may come back to a Vercel preview; real ones only to our site.
  const origin = !LIVE && PREVIEW_ORIGIN.test(String(b.origin)) ? b.origin : SITE_URL;
  const line = (name: string, price: number) => ({ quantity: n, price_data: { currency: 'aed', unit_amount: price * 100, product_data: { name } } });
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [
      line(`Swappo Studio: personalised film, ${len.minutes} minutes, HD`, len.price),
      ...(order.uhd ? [line('4K version', CATALOG.price4k)] : []),
      ...(order.frame ? [line('Framed poster, delivered in the UAE', CATALOG.framePrice)] : []),
    ],
    locale: STRIPE_LOCALE[lang] ?? 'auto',
    ...(order.frame ? { shipping_address_collection: { allowed_countries: ['AE'] } } : {}),
    success_url: `${origin}/pages/studio-track.html?lang=${lang}&o=${token}`,
    cancel_url: `${origin}/pages/studio-order.html?lang=${lang}&resume=${token}`,
    // No first name here: Stripe does not need to know it.
    metadata: { kind: 'studio', order_id: row.id },
    payment_intent_data: { metadata: { kind: 'studio', order_id: row.id } },
  }, { idempotencyKey: 'studio-' + row.id });
  must(await db.from('studio_orders').update({ stripe_session_id: session.id }).eq('id', row.id));
  return { url: session.url };
}

// What the holder of the link sees. Never the whole row.
async function view(o: any) {
  if ((o.status === 'pending' || o.status === 'expired') && o.stripe_session_id) {
    // Back from Stripe before the webhook: ask Stripe directly.
    const s = await stripe.checkout.sessions.retrieve(o.stripe_session_id);
    if (s.payment_status === 'paid') { await markPaid(s); o = await orderBy(o.token); }
  }
  const films = await filmsOf(o.id);
  const ready = ['ready', 'delivered'].includes(o.status);
  let character = null;
  if (o.character_path && ['character', 'production', 'ready', 'delivered'].includes(o.status)) {
    character = (await media().createSignedUrl(o.character_path, 3600)).data?.signedUrl ?? null;
  }
  return {
    status: o.status, kid: o.kid_name, age: o.kid_age, tel: o.status === 'pending' ? o.tel : undefined,
    length: o.length, uhd: o.with_4k, frame: o.with_frame, total: o.amount_aed, test: !o.livemode,
    consent: !!o.consent_at, photosDeleted: !!o.photos_deleted_at, character, note: o.character_note,
    films: films.map((f) => ({ film: f.film, code: ready && f.video_path ? f.code : null, enabled: f.enabled })),
  };
}

// ── Photos ────────────────────────────────────────────────
const listPhotos = async (id: string) => (must(await photos().list(id)) ?? []) as any[];

async function photoUrls(b: any) {
  const o = await orderBy(b.token);
  if (o.status !== 'paid') throw new Refused('wrong_step', 409);
  const name = String(b.consent?.name ?? '').trim().slice(0, 80);
  if (b.consent?.ok !== true || b.consent?.version !== CONSENT_VERSION || name.length < 2) throw new Refused('consent_required');
  const types: string[] = Array.isArray(b.types) ? b.types : [];
  if (types.length < MIN_PHOTOS || types.length > MAX_PHOTOS || types.some((t) => !Object.hasOwn(EXT, t))) throw new Refused('bad_photos');
  // The consent is written down BEFORE any photo can arrive.
  must(await db.from('studio_orders').update({ consent_name: name, consent_version: CONSENT_VERSION, consent_at: new Date().toISOString(), photos_deleted_at: null }).eq('id', o.id));
  const old = await listPhotos(o.id);      // a first attempt that stopped half-way
  if (old.length) must(await photos().remove(old.map((f) => `${o.id}/${f.name}`)));
  const urls = await Promise.all(types.map(async (t, i) => (must(await photos().createSignedUploadUrl(`${o.id}/${i + 1}-${hex(4)}.${EXT[t]}`)) as any).signedUrl));
  return { urls };
}
async function photosDone(b: any) {
  const o = await orderBy(b.token);
  if (o.status !== 'paid') throw new Refused('wrong_step', 409);
  if (!o.consent_at) throw new Refused('consent_required');
  if ((await listPhotos(o.id)).length < MIN_PHOTOS) throw new Refused('bad_photos');
  await move(o.id, ['paid'], { status: 'photos' });
  return view(await orderBy(b.token));
}
async function photosDelete(b: any) {
  const o = await orderBy(b.token);
  const files = await listPhotos(o.id);
  if (files.length) must(await photos().remove(files.map((f) => `${o.id}/${f.name}`)));
  must(await db.from('studio_orders').update({ photos_deleted_at: new Date().toISOString() }).eq('id', o.id));
  await move(o.id, ['photos'], { status: 'paid' });   // not used yet: new photos are needed
  return view(await orderBy(b.token));
}

async function character(b: any) {
  const o = await orderBy(b.token);
  const note = String(b.note ?? '').trim().slice(0, 500);
  if (b.ok !== true && !note) throw new Refused('note_required');
  const moved = await move(o.id, ['character'], b.ok === true
    ? { status: 'production', character_ok_at: new Date().toISOString(), character_note: null }
    : { status: 'photos', character_note: note });
  if (!moved) throw new Refused('wrong_step', 409);
  return view(await orderBy(b.token));
}

async function filmSwitch(b: any) {
  const o = await orderBy(b.token);
  must(await db.from('studio_films').update({ enabled: b.enabled === true }).eq('order_id', o.id).eq('code', String(b.code)));
  return view(o);
}

// ── The page a QR code opens: public, so the strict minimum ──
async function film(b: any) {
  const code = String(b.code ?? '');
  if (!/^[a-z0-9]{10,24}$/.test(code)) throw new Refused('not_found', 404);
  const f: any = must(await db.from('studio_films').select('film, video_path, enabled, order_id').eq('code', code).maybeSingle());
  const o: any = f && must(await db.from('studio_orders').select('status, kid_name').eq('id', f.order_id).maybeSingle());
  if (!o || !f.video_path || !['ready', 'delivered'].includes(o.status)) throw new Refused('not_found', 404);
  if (!f.enabled) return { off: true };
  const video = /^https:\/\//.test(f.video_path) ? f.video_path : (must(await media().createSignedUrl(f.video_path, 6 * 3600)) as any).signedUrl;
  return { film: f.film, kid: o.kid_name, video };
}

// ── Emails ────────────────────────────────────────────────
async function mail(b: any) {
  const o: any = must(await db.from('studio_orders').select('*').eq('id', String(b.id ?? '')).maybeSingle());
  if (!o) return { skipped: true };
  const list = [mailFor(o, `${SITE_URL}/pages/studio-track.html?lang=${o.lang}&o=${o.token}`), teamMailFor(o)].filter(Boolean) as any[];
  if (!list.length || !env('RESEND_API_KEY')) return { skipped: true };
  // Claim first: two calls for the same status send one email.
  const claimed = must(await db.from('studio_orders').update({ mailed_status: o.status })
    .eq('id', o.id).eq('status', o.status).or(`mailed_status.is.null,mailed_status.neq.${o.status}`).select('id').maybeSingle());
  if (!claimed) return { skipped: true };
  const sent = await Promise.all(list.map((m) => fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('RESEND_FROM') || 'Swappo <noreply@send.swappo.ae>', reply_to: 'contact@swappo.ae', ...m }),
  }).then((r) => r.ok, () => false)));
  if (!sent[0]) {
    console.error('[studio] email refused, order', o.id, o.status);
    await db.from('studio_orders').update({ mailed_status: null }).eq('id', o.id);
  }
  return { sent: sent.filter(Boolean).length };
}

// ── Stripe ────────────────────────────────────────────────
async function webhook(req: Request, sig: string) {
  const secret = env('STUDIO_WEBHOOK_SECRET');
  if (!secret) return new Response('Webhook secret not configured', { status: 500 });
  let event: any;
  try {
    event = await stripe.webhooks.constructEventAsync(await req.text(), sig, secret, undefined, cryptoProvider);
  } catch { return new Response('Invalid signature', { status: 400 }); }

  const x = event.data.object;
  // Pro and boost events reach this endpoint too: stripe-webhook handles those.
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    await markPaid(x);
  } else if (event.type === 'checkout.session.expired' && x.metadata?.kind === 'studio') {
    await move(x.metadata.order_id, ['pending'], { status: 'expired' });
  } else if (event.type === 'charge.refunded' && x.refunded && x.payment_intent) {
    must(await db.from('studio_orders').update({ status: 'refunded' }).eq('stripe_payment_intent', x.payment_intent));
  }
  return new Response('ok');
}

const ACTIONS: Record<string, (b: any) => Promise<unknown>> = {
  checkout, film, mail, character,
  order: async (b) => view(await orderBy(b.token)),
  'photo-urls': photoUrls, 'photos-done': photosDone, 'photos-delete': photosDelete, 'film-switch': filmSwitch,
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const sig = req.headers.get('stripe-signature');
    if (sig) return await webhook(req, sig);      // an error below → 500 → Stripe tries again
    const b = await req.json().catch(() => null);
    const run = b && Object.hasOwn(ACTIONS, b.action) ? ACTIONS[b.action] : null;
    if (!run) return json({ error: 'unknown_action' }, 400);
    return json(await run(b));
  } catch (e: any) {
    if (e instanceof Refused) return json({ error: e.code }, e.status);
    console.error('[studio]', e?.message ?? e);
    return json({ error: 'server' }, 500);
  }
});
