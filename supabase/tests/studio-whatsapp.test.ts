// Swappo Studio on WhatsApp, end to end, against an in-memory Supabase, Meta and Claude.
//   deno test --no-lock --no-check --node-modules-dir=none -A supabase/tests/studio-whatsapp.test.ts
// deno-lint-ignore-file no-explicit-any
import { createHash, createHmac } from 'node:crypto';
import { ALL, LANGS, TEMPLATES } from '../functions/studio-whatsapp/texts.ts';

const KEY = 'k'.repeat(24);
for (const [k, v] of Object.entries({
  SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service', WA_TOKEN: 'tok', WA_PHONE_ID: 'PH', WA_ACCOUNT_ID: 'AC', WA_APP_SECRET: 'sec',
  WA_VERIFY_TOKEN: 'verify', STUDIO_SIM_HASH: createHash('sha256').update(KEY).digest('hex'), ANTHROPIC_API_KEY: 'a', RESEND_API_KEY: 're', WA_ALBUM_MS: '30',
})) Deno.env.set(k, v);

const db: Record<string, any[]> = { studio_orders: [], studio_films: [], studio_wa: [], studio_wa_log: [] };
const PK: Record<string, string> = { studio_orders: 'id', studio_films: 'id', studio_wa: 'order_id', studio_wa_log: 'id' };
const files: Record<string, string[]> = {};
let sent: any[] = [], mails: any[] = [], asked: any[] = [], ai: any = { answer: 'In this chat.', handoff: false }, metaDown = false, clock = 0;

function match(row: any, q: URLSearchParams) {
  const one = (k: string, e: string): boolean => {
    const i = e.indexOf('.'), op = e.slice(0, i), v = e.slice(i + 1), x = row[k];
    if (op === 'eq') return String(x) === v;
    if (op === 'neq') return x != null && String(x) !== v;
    if (op === 'is') return x == null;
    if (op === 'gte') return String(x) >= v;
    if (op === 'lt') return String(x) < v;
    if (op === 'in') return v.slice(1, -1).split(',').map((s) => s.replace(/"/g, '')).includes(String(x));
    throw new Error('op ' + op);
  };
  for (const [k, e] of q) {
    if (['select', 'order', 'limit', 'columns', 'on_conflict'].includes(k)) continue;
    if (k === 'or') { if (!e.slice(1, -1).split(',').some((p) => one(p.slice(0, p.indexOf('.')), p.slice(p.indexOf('.') + 1)))) return false; }
    else if (!one(k, e)) return false;
  }
  return true;
}
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });

globalThis.fetch = (async (input: any, init: any = {}) => {
  const req = new Request(input, init), u = new URL(req.url);
  if (u.pathname.startsWith('/storage/v1/object/studio-photos/') && req.method === 'POST') {
    const [dir, name] = u.pathname.split('/').slice(-2); (files[dir] ??= []).push(name); await req.arrayBuffer(); return reply({ Key: name });
  }
  const body = await req.text();
  if (u.host === 'api.resend.com') { mails.push(JSON.parse(body)); return reply({ id: 'm' }); }
  if (u.host === 'api.anthropic.com') {
    asked.push(JSON.parse(body));
    return ai ? reply({ id: 'x', type: 'message', role: 'assistant', model: 'm', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(ai) }], usage: {} }) : reply({ error: {} }, 500);
  }
  if (u.host === 'graph.facebook.com') {
    if (req.headers.get('authorization') !== 'Bearer tok') throw new Error('no token');
    if (u.pathname.endsWith('/PH/messages')) {
      if (metaDown) return reply({ error: { code: 1, message: 'down' } }, 500);
      sent.push(JSON.parse(body)); return reply({ messages: [{ id: 'wamid.out' + crypto.randomUUID() }] });
    }
    if (u.pathname.endsWith('/PH')) return reply({ display_phone_number: '+1 555' });
    return reply({ url: 'https://lookaside.fbsbx.com/x', mime_type: 'image/jpeg', file_size: 10 });
  }
  if (u.host === 'lookaside.fbsbx.com') return new Response(new Uint8Array([1, 2]));
  if (u.pathname.startsWith('/rest/v1/')) {
    const name = u.pathname.split('/').pop()!, t = db[name];
    let out: any[] = [];
    if (req.method === 'POST') {
      for (const r of [JSON.parse(body)].flat()) {
        const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), at: String(++clock).padStart(30, '0'), ...(name === 'studio_wa' ? { agreed: false, step: '', off: false, sim: false, test: false, sent_status: null } : {}), ...r };
        if (t.some((x) => x[PK[name]] === row[PK[name]])) { if (req.headers.get('prefer')?.includes('ignore-duplicates')) continue; return reply({ code: '23505', message: 'dup' }, 409); }
        t.push(row); out.push(row);
      }
    } else {
      out = t.filter((r) => match(r, u.searchParams));
      if (req.method === 'PATCH') out.forEach((r) => Object.assign(r, JSON.parse(body)));
      if (req.method === 'DELETE') db[name] = t.filter((r) => !out.includes(r));
      const by = (u.searchParams.get('order') ?? '').split(',').filter(Boolean).map((s) => s.split('.'));
      if (by.length) out.sort((a, b) => { for (const [k, d] of by) { const c = String(a[k]).localeCompare(String(b[k])); if (c) return d === 'desc' ? -c : c; } return 0; });
      const n = Number(u.searchParams.get('limit')); if (n) out = out.slice(0, n);
    }
    if (req.headers.get('accept')?.includes('pgrst.object')) return out.length === 1 ? reply(out[0]) : reply({ code: 'PGRST116', details: `Results contain ${out.length} rows`, message: 'x' }, 406);
    return reply(out);
  }
  const s = u.pathname.replace('/storage/v1/object/', '');
  if (s.startsWith('sign/')) return reply({ signedURL: '/object/' + s + '?token=t' });
  if (s.startsWith('list/')) return reply((files[JSON.parse(body).prefix] ?? []).map((name) => ({ name })));
  if (req.method === 'DELETE') { JSON.parse(body).prefixes.forEach((p: string) => { const [d, n] = p.split('/'); files[d] = files[d].filter((x) => x !== n); }); return reply([]); }
  throw new Error('unexpected ' + req.method + ' ' + u);
}) as any;

let handler: (r: Request) => Promise<Response>;
(Deno as any).serve = (h: any) => { handler = h; };
const { international } = await import('../functions/studio-whatsapp/index.ts');

const call = async (b: any) => { const r = await handler(new Request('https://f', { method: 'POST', body: JSON.stringify(b) })); return { s: r.status, ...(await r.json()) }; };
const meta = async (messages: any[], secret = 'sec', phone = 'PH') => {
  const raw = JSON.stringify({ entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: phone }, contacts: [{ user_id: 'AE.1' }], messages } }] }] });
  return (await handler(new Request('https://f', { method: 'POST', body: raw, headers: { 'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex') } }))).status;
};
let n = 0;
const FROM = '971505550142';
const msg = (x: any, from: any = FROM) => ({ id: 'wamid.' + ++n, ...(from ? { from } : {}), from_user_id: from === FROM || !from ? 'AE.1' : 'AE.2', ...x });
const say = (body: string) => msg({ type: 'text', text: { body } });
const tap = (id: string) => msg({ type: 'interactive', interactive: { button_reply: { id, title: 'x' } } });
const photo = () => msg({ type: 'image', image: { id: 'MEDIA' } });
const is = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`); };
const last = () => { const m = sent.at(-1); return m?.interactive?.body?.text ?? m?.text?.body ?? m?.template?.name; };
const o = { id: 'order-1', token: 't', status: 'paid', length: 'short', kid_name: 'Noor', kid_age: 6, tel: '0505550142', lang: 'fr', amount_aed: 199, livemode: true, created_at: '2027-01-01', consent_at: null } as any;
const wa = () => db.studio_wa.find((w) => w.order_id === 'order-1');

Deno.test('texts: every language, every key, WhatsApp limits', () => {
  const keys = Object.keys(ALL.en);
  for (const l of LANGS) {
    is(Object.keys(ALL[l]), keys, l);
    for (const k of keys) {
      is((ALL[l][k].match(/\{\w+\}/g) ?? []).sort(), (ALL.en[k].match(/\{\w+\}/g) ?? []).sort(), l + k);
      if (ALL[l][k].length > 1000) throw new Error('long ' + l + k);
    }
    for (const k of ['agree', 'done', 'yes', 'change', 'watch', 'delyes', 'delno']) if (ALL[l][k].length > 20) throw new Error('button ' + l + k);
    for (const t of Object.values(TEMPLATES)) { if (t[l][1].length > 20 || /\{/.test(t[l][0])) throw new Error('template ' + l); }
  }
});

Deno.test('numbers', () => {
  for (const x of ['050 555 0142', '505550142', '+971 50 555 0142', '00971505550142', '9710505550142']) is(international(x), FROM, x);
  is(international('+33 6 12 34 56 78'), '33612345678');
});

Deno.test('doors: address check, signature, key', async () => {
  is((await handler(new Request('https://f?hub.verify_token=no&hub.challenge=7'))).status, 403);
  is(await (await handler(new Request('https://f?hub.verify_token=verify&hub.challenge=7'))).text(), '7');
  is(await meta([say('hi')], 'wrong'), 401);
  is((await call({ action: 'sim-start' })).s, 403);
  is((await call({ action: 'toString' })).error, 'unknown_action');
});

Deno.test('a stranger and another number get nothing', async () => {
  db.studio_orders.push(o);
  is(await meta([msg({ type: 'text', text: { body: 'hello' } }, '971500000001')]), 200);
  is(await meta([say('hi')], 'sec', 'OTHER'), 200);
  is(sent.length, 0);
});

Deno.test('paid: one template, without the first name', async () => {
  is((await call({ action: 'notify', id: o.id })).sent, true);
  is((await call({ action: 'notify', id: o.id })).skipped, true);
  is([sent.length, sent[0].to, last(), sent[0].template.language.code], [1, FROM, 'studio_order_paid', 'fr']);
  is(JSON.stringify(sent[0]).includes('Noor'), false);
});

Deno.test('Meta down: nothing is lost', async () => {
  wa().sent_status = null; metaDown = true;
  is((await call({ action: 'notify', id: o.id })).s, 500); is(wa().sent_status, null);
  const m = say('bonjour');
  is(await meta([m]), 500); metaDown = false;
  wa().last_in_at = null; sent = [];
  is(await meta([m]), 200); is(last().includes('votre accord'), true);
  is(await meta([m]), 200); is(sent.length, 1, 'delivered twice, answered once');
});

Deno.test('no photo before the signed consent', async () => {
  await meta([photo()]); is(files['order-1'] ?? [], []);
  await meta([tap('agree:order-1')]); is(o.consent_at, null); is(last(), ALL.fr.name);
  await meta([photo()]); is(files['order-1'] ?? [], []);
  await meta([say('Pourquoi mon nom ?')]); is(o.consent_at, null, 'a question is not a signature');
  await meta([say('Sara Ben Ali')]);
  is([o.consent_name, o.consent_version, !!o.consent_at], ['Sara Ben Ali', '2027-01-wa', true]); is(last().includes('3 à 5 photos'), true);
});

Deno.test('an album gets one answer', async () => {
  sent = [];
  await Promise.all([meta([photo()]), meta([photo()])]); is(sent.length, 1); is(last(), 'Photos reçues : 2. Il en faut au moins 3, envoyez-nous les autres.');
  await meta([tap('done:order-1')]); is(o.status, 'paid', 'two are not enough');
  await meta([photo()]); is(sent.at(-1).interactive.action.buttons[0].reply.id, 'done:order-1');
  await meta([tap('done:order-1')]); is(o.status, 'photos'); is(files['order-1'].length, 3);
});

Deno.test('character: approve or change, inside and outside the 24 hours', async () => {
  Object.assign(o, { status: 'character', character_path: 'c.jpg' });
  await call({ action: 'notify', id: o.id }); is(sent.at(-1).interactive.header.image.link.startsWith('https://db.test/'), true);
  await meta([tap('change:order-1')]); await meta([say('Les cheveux plus longs')]);
  is([o.status, o.character_note], ['photos', 'Les cheveux plus longs']);
  await call({ action: 'notify', id: o.id });                      // the trigger, on 'photos'
  o.status = 'character'; wa().last_in_at = '2020-01-01T00:00:00Z';
  await call({ action: 'notify', id: o.id }); is(last(), 'studio_character_ready');
  await meta([msg({ type: 'button', button: { payload: 'show:order-1', text: 'Voir' } })]); is(sent.at(-1).interactive.action.buttons.length, 2);
  await meta([tap('yes:order-1')]); is(o.status, 'production');
  const k = sent.length; await meta([tap('yes:order-1')]); is([o.status, sent.length], ['production', k + 1], 'tapped twice');
});

Deno.test('questions: answered, or passed to the team', async () => {
  await meta([say('Et après ?')]); is(last(), 'In this chat.'); is(mails.length, 0);
  ai = { answer: 'The team will answer.', handoff: true }; await meta([say('Remboursement ?')]); is(mails.length, 1);
  ai = null; await meta([say('Allo ?')]); is(last(), ALL.fr.help); is(mails.length, 2);
  is(JSON.stringify(asked).includes('Noor') && asked[0].system.includes('Noor'), false);
});

Deno.test('film, without a phone number in the message', async () => {
  db.studio_films.push({ id: 'f', order_id: o.id, code: 'abc', video_path: 'f.mp4', created_at: '1' });
  o.status = 'ready'; await call({ action: 'notify', id: o.id });
  is(sent.at(-1).interactive.action.parameters.url, 'https://www.swappo.ae/f/abc');
  await meta([msg({ type: 'text', text: { body: 'STOP' } }, null)]); is([last(), wa().off], [ALL.fr.stop, true]);
});

Deno.test('photos deleted on request', async () => {
  Object.assign(o, { status: 'photos' });
  await meta([say('supprimer')]); is(files['order-1'].length, 3); await meta([tap('del:order-1')]);
  is([files['order-1'].length, o.status, !!o.photos_deleted_at], [0, 'paid', true]);
});

Deno.test('an account that did not consent never sees the child', async () => {
  const p = { ...o, id: 'order-2', tel: '0505550199', status: 'character', character_path: 'c.jpg', lang: 'en' }; db.studio_orders.push(p); sent = [];
  is((await call({ action: 'notify', id: p.id })).skipped, true);
  await meta([msg({ type: 'text', text: { body: 'hi' } }, '971505550199')]); is(sent.length, 1); is(last(), ALL.en.page);
  await meta([msg({ type: 'interactive', interactive: { button_reply: { id: 'yes:order-2' } } }, '971505550199')]); is(p.status, 'character');
  sent = []; await meta([msg({ type: 'interactive', interactive: { button_reply: { id: 'del:order-1' } } }, '971505550199')]); is(last(), ALL.en.page, 'someone else\'s order');
});

Deno.test('test page: the whole path, nothing reaches WhatsApp', async () => {
  sent = []; mails = []; ai = { answer: 'ok', handoff: true };
  const { id } = await call({ action: 'sim-start', key: KEY, lang: 'ar' });
  const go = (b: any) => call({ key: KEY, id, ...b });
  await go({ action: 'sim-in', button: 'show:' + id }); await go({ action: 'sim-in', button: 'agree:' + id }); await go({ action: 'sim-in', text: 'سارة بن علي' });
  await Promise.all([1, 2, 3].map(() => go({ action: 'sim-in', photo: true }))); await go({ action: 'sim-in', button: 'done:' + id });
  is((await go({ action: 'sim-next' })).ok, true); await go({ action: 'sim-in', button: 'yes:' + id }); await go({ action: 'sim-next' });
  const r = await go({ action: 'sim-log' }); is(r.status, 'ready'); is(r.log.at(-1).payload.interactive.type, 'cta_url'); is(r.log[0].words[1], 'ابدأ');
  await go({ action: 'sim-in', text: 'x' }); is([sent.length, mails.length], [0, 0]);
  is((await call({ action: 'sim-next', key: KEY, id: 'order-1' })).s, 404, 'never on a real order');
  is((await call({ action: 'sim-start', key: KEY, tel: '050 555 0177' })).number, '+1 555'); is(sent[0].to, '971505550177');
});
