// Swappo Studio function, end to end, against an in-memory Supabase, Stripe and Resend.
//   deno test --no-lock --no-check --node-modules-dir=none -A supabase/tests/studio.test.ts
// deno-lint-ignore-file no-explicit-any
import { createHmac } from 'node:crypto';

for (const [k, v] of Object.entries({
  SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service', STRIPE_SECRET_KEY: 'sk_test_x',
  STUDIO_WEBHOOK_SECRET: 'whsec_x', RESEND_API_KEY: 're_x', SITE_URL: 'https://www.swappo.ae',
})) Deno.env.set(k, v);

const db: Record<string, any[]> = { studio_orders: [], studio_films: [] };
const files: Record<string, string[]> = {};
const sessions: Record<string, any> = {};
const mails: any[] = [];
let lastSession: URLSearchParams;

function match(row: any, q: URLSearchParams) {
  const one = (k: string, e: string): boolean => {
    const i = e.indexOf('.'), op = e.slice(0, i), v = e.slice(i + 1), x = row[k];
    if (op === 'eq') return String(x) === v;
    if (op === 'neq') return x != null && String(x) !== v;
    if (op === 'is') return x == null;
    if (op === 'gte') return String(x) >= v;
    if (op === 'in') return v.slice(1, -1).split(',').map((s) => s.replace(/"/g, '')).includes(String(x));
    throw new Error('op ' + op);
  };
  for (const [k, e] of q) {
    if (['select', 'order', 'limit', 'columns'].includes(k)) continue;
    if (k === 'or') { if (!e.slice(1, -1).split(',').some((p) => one(p.slice(0, p.indexOf('.')), p.slice(p.indexOf('.') + 1)))) return false; }
    else if (!one(k, e)) return false;
  }
  return true;
}
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });

globalThis.fetch = (async (input: any, init: any = {}) => {
  const req = new Request(input, init), u = new URL(req.url), body = await req.text();
  if (u.host === 'api.resend.com') { mails.push(JSON.parse(body)); return reply({ id: 'm' }); }
  if (u.host === 'api.stripe.com') {
    if (req.method === 'GET') return reply(sessions[u.pathname.split('/').pop()!]);
    lastSession = new URLSearchParams(body);
    const id = 'cs_' + (Object.keys(sessions).length + 1);
    sessions[id] = { id, object: 'checkout.session', url: 'https://checkout.stripe.com/' + id, payment_status: 'unpaid', payment_intent: null,
      metadata: { kind: lastSession.get('metadata[kind]'), order_id: lastSession.get('metadata[order_id]') }, customer_details: { email: 'parent@example.com' } };
    return reply(sessions[id]);
  }
  if (u.pathname.startsWith('/rest/v1/')) {
    const t = db[u.pathname.split('/').pop()!];
    let out: any[] = [];
    if (req.method === 'POST') {
      out = [JSON.parse(body)].flat().map((r) => ({ id: crypto.randomUUID(), status: 'pending', enabled: true, created_at: new Date().toISOString(), ...r }));
      t.push(...out);
    } else {
      out = t.filter((r) => match(r, u.searchParams));
      if (req.method === 'PATCH') out.forEach((r) => Object.assign(r, JSON.parse(body)));
    }
    if (req.headers.get('accept')?.includes('pgrst.object')) return out.length === 1 ? reply(out[0]) : reply({ code: 'PGRST116', details: `Results contain ${out.length} rows`, message: 'x' }, 406);
    return reply(out);
  }
  const s = u.pathname.replace('/storage/v1/object/', '');
  if (s.startsWith('upload/sign/')) return reply({ url: '/object/' + s + '?token=t' });
  if (s.startsWith('sign/')) return reply({ signedURL: '/object/' + s + '?token=t' });
  if (s.startsWith('list/')) return reply((files[JSON.parse(body).prefix] ?? []).map((name) => ({ name })));
  if (req.method === 'DELETE') { JSON.parse(body).prefixes.forEach((p: string) => { const [d, n] = p.split('/'); files[d] = files[d].filter((x) => x !== n); }); return reply([]); }
  throw new Error('unexpected ' + req.method + ' ' + u);
}) as any;

let handler: (r: Request) => Promise<Response>;
(Deno as any).serve = (h: any) => { handler = h; };
await import('../functions/studio/index.ts');

const call = async (b: any) => { const r = await handler(new Request('https://f', { method: 'POST', body: JSON.stringify(b) })); return { s: r.status, ...(await r.json()) }; };
const event = async (type: string, object: any, secret = 'whsec_x') => {
  const payload = JSON.stringify({ id: 'evt', object: 'event', type, data: { object } });
  const at = Math.floor(Date.now() / 1000);
  const sig = `t=${at},v1=${createHmac('sha256', secret).update(`${at}.${payload}`).digest('hex')}`;
  return (await handler(new Request('https://f', { method: 'POST', body: payload, headers: { 'stripe-signature': sig } }))).status;
};
const is = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };

const C = (globalThis as any).STUDIO_CATALOG;
const [f1, f2] = C.films.map((f: any) => f.id);
const good = { action: 'checkout', films: [f1, f2], length: 'short', uhd: true, frame: true, kid: 'ريان', age: 6, tel: '050 555 0142', lang: 'ar', total: 2 * (C.lengths[0].price + C.price4k + C.framePrice) };
const order = () => db.studio_orders[0];
let token: string;

Deno.test('a wrong order never reaches Stripe', async () => {
  for (const [patch, code] of [
    [{ total: 1 }, 'price_changed'], [{ films: ['nope'] }, 'bad_order'], [{ films: [f1, f1] }, 'bad_order'], [{ films: [] }, 'bad_order'],
    [{ length: 'constructor' }, 'bad_order'], [{ length: 'medium' }, 'bad_order'], [{ kid: '' }, 'bad_child'], [{ age: 2 }, 'bad_child'], [{ tel: '12' }, 'bad_child'],
  ] as any) is((await call({ ...good, ...patch })).error, code, JSON.stringify(patch));
  is(db.studio_orders.length, 0); is(Object.keys(sessions).length, 0);
  is((await call({ action: 'toString' })).error, 'unknown_action');
});

Deno.test('checkout charges the catalogue price, without the first name', async () => {
  const r = await call({ ...good, origin: 'https://evil.example' });
  is(r.url, 'https://checkout.stripe.com/cs_1');
  is(lastSession.get('line_items[0][price_data][unit_amount]'), String(C.lengths[0].price * 100));
  is(lastSession.get('line_items[1][price_data][unit_amount]'), String(C.price4k * 100));
  is(lastSession.get('line_items[2][quantity]'), '2'); is(order().with_4k, true);
  is(lastSession.get('shipping_address_collection[allowed_countries][0]'), 'AE');
  is(decodeURIComponent(lastSession.toString()).includes('ريان'), false);
  is(lastSession.get('success_url')!.startsWith('https://www.swappo.ae/pages/studio-track.html'), true);
  token = order().token; is(token.length, 48);
  is(new Set(db.studio_films.map((f) => f.code)).size, 2);
});

Deno.test('unpaid: no photos; paid by webhook or on return, once', async () => {
  is((await call({ action: 'photo-urls', token, consent: { ok: true, name: 'Sara', version: '2027-01' }, types: ['image/jpeg', 'image/jpeg', 'image/jpeg'] })).error, 'wrong_step');
  is((await call({ action: 'order', token })).status, 'pending');
  is(await event('checkout.session.completed', { ...sessions.cs_1, payment_status: 'paid' }, 'whsec_bad'), 400);
  is(await event('checkout.session.completed', sessions.cs_1), 200); is(order().status, 'pending', 'unpaid session');
  is(await event('checkout.session.completed', { ...sessions.cs_1, payment_status: 'paid', metadata: { kind: 'boost', order_id: order().id } }), 200); is(order().status, 'pending', 'not ours');
  Object.assign(sessions.cs_1, { payment_status: 'paid', payment_intent: 'pi_1' });
  is((await call({ action: 'order', token })).status, 'paid');
  const at = order().paid_at;
  is(await event('checkout.session.completed', sessions.cs_1), 200); is(order().paid_at, at);
  is((await call({ action: 'mail', id: order().id })).sent, 2);
  is((await call({ action: 'mail', id: order().id })).skipped, true);
  is(mails[0].html.includes(token) && mails[0].html.includes('dir="rtl"'), true);
  is(JSON.stringify(mails[1]).includes('ريان'), false, 'no child name in the team mail');
});

Deno.test('photos need the consent', async () => {
  const types = ['image/jpeg', 'image/png', 'image/heic'];
  is((await call({ action: 'photo-urls', token, types })).error, 'consent_required');
  is((await call({ action: 'photo-urls', token, consent: { ok: true, name: 'Sara', version: 'old' }, types })).error, 'consent_required');
  const consent = { ok: true, name: 'Sara', version: '2027-01' };
  is((await call({ action: 'photo-urls', token, consent, types: types.slice(1) })).error, 'bad_photos');
  is((await call({ action: 'photo-urls', token, consent, types: [...types.slice(1), 'text/html'] })).error, 'bad_photos');
  const r = await call({ action: 'photo-urls', token, consent, types });
  is(r.urls.length, 3); is(!!order().consent_at, true);
  is((await call({ action: 'photos-done', token })).error, 'bad_photos');
  files[order().id] = ['1.jpg', '2.png', '3.heic'];
  is((await call({ action: 'photos-done', token })).status, 'photos');
  const d = await call({ action: 'photos-delete', token });
  is([d.status, d.photosDeleted, files[order().id].length], ['paid', true, 0]);
  await call({ action: 'photo-urls', token, consent, types }); files[order().id] = ['1.jpg', '2.png', '3.heic'];
  await call({ action: 'photos-done', token });
});

Deno.test('character, film, switch, refund', async () => {
  is((await call({ action: 'character', token, ok: true })).error, 'wrong_step');
  Object.assign(order(), { status: 'character', character_path: 'c/1.png' });
  is((await call({ action: 'order', token })).character.startsWith('https://db.test/storage'), true);
  is((await call({ action: 'character', token, ok: false })).error, 'note_required');
  is((await call({ action: 'character', token, ok: false, note: 'hair' })).status, 'photos');
  order().status = 'character';
  is((await call({ action: 'character', token, ok: true })).status, 'production');
  const f = db.studio_films[0]; f.video_path = 'v/1.mp4';
  is((await call({ action: 'film', code: f.code })).s, 404, 'not ready yet');
  order().status = 'ready';
  const pub = await call({ action: 'film', code: f.code });
  is(Object.keys(pub).sort(), ['film', 'kid', 's', 'video']);
  await call({ action: 'film-switch', token, code: f.code, enabled: false });
  is((await call({ action: 'film', code: f.code })).off, true);
  await call({ action: 'film-switch', token, code: f.code, enabled: true });
  is((await call({ action: 'film', code: f.code })).kid, 'ريان');
  is((await call({ action: 'film-switch', token: 'f'.repeat(48), code: f.code, enabled: false })).s, 404);
  is(await event('charge.refunded', { refunded: false, payment_intent: 'pi_1' }), 200); is(order().status, 'ready');
  is(await event('charge.refunded', { refunded: true, payment_intent: 'pi_1' }), 200); is(order().status, 'refunded');
});

Deno.test('too many orders from one number', async () => {
  const codes = []; for (let i = 0; i < 9; i++) codes.push((await call(good)).error ?? 'ok');
  is(codes.slice(6), ['ok', 'too_many', 'too_many']);
});
