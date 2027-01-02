// Vercel Edge Middleware — server-side share previews for product pages.
//
// WhatsApp, Messenger, Instagram, Telegram, X, iMessage, LinkedIn, Google…
// fetch product.html WITHOUT running JavaScript, so they only ever saw the
// generic "Product — Swappo" tags. For EVERY request to
// /pages/product.html?id=<uuid> (no user-agent sniffing — crawler lists
// always miss one) we fetch the item from Supabase (anon key, public RLS)
// and serve the very same static page with <title>, description, og:* and
// canonical rewritten for that item. Same scripts, same markup for humans;
// the edge caches each item page for a few minutes.
//
// No framework, no dependencies — Web APIs only (Edge runtime).

// It also serves the ?lang=fr|ar|ur|ru version of the main public pages with a
// translated head, so that Google can index each language (hreflang).

export const config = {
  matcher: ['/', '/pages/product.html', '/pages/catalogue.html', '/pages/giveaway.html', '/pages/pricing.html',
    '/index.html', '/pages/terms.html', '/pages/privacy.html',   // Studio parts of public pages
    '/pages/:studio(studio.*)', '/f/:path*', '/assets/studio/:path*', '/video/:studio(studio.*)',
    '/js/:studio(studio.*)', '/css/:studio(swappo-studio.*)', '/docs/:studio(STUDIO.*)'],
};

const SUPABASE_URL = 'https://cbhdjqionkvqiflmqchu.supabase.co';
const ANON_KEY = 'sb_publishable_aNOfDT5NUGDTN0HH5-uLuA_b58nEslu';
const SITE = 'https://www.swappo.ae';
const LOGO = SITE + '/assets/brand/swappo-logo-master.png';
const RENDERER_UA = 'swappo-og-renderer';


const CONDITION = { new: 'New', like_new: 'Like new', good: 'Good', fair: 'Fair' };
const UUID = /^[0-9a-f-]{32,36}$/i;

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

async function fetchItem(id) {
  const q = new URLSearchParams({
    select: 'id,brand,model,price,photos,category,condition,emirate,city,is_giveaway,status',
    id: 'eq.' + id,
    limit: '1',
  });
  const r = await fetch(SUPABASE_URL + '/rest/v1/items?' + q.toString(), {
    headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + ANON_KEY },
  });
  // An outage must not look like a deleted listing (that would mean noindex).
  if (!r.ok) throw new Error('items ' + r.status);
  const rows = await r.json();
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

// Uploads made after 2026-09-15 also store a ~600 px JPEG next to each photo
// (<uuid>_og.jpg). WhatsApp only renders preview images under ~300 KB, so we
// prefer it and fall back to the original (or the logo) when it is missing.
async function pickImage(item) {
  const first = Array.isArray(item.photos) && item.photos[0] ? String(item.photos[0]) : '';
  if (!first) return LOGO;
  const thumb = first.replace(/\.(webp|jpe?g|png)(\?.*)?$/i, '_og.jpg');
  if (thumb !== first) {
    try {
      const h = await fetch(thumb, { method: 'HEAD' });
      if (h.ok) return thumb;
    } catch (_) { /* fall through */ }
  }
  return first;
}

// Only live listings belong in Google; the others keep working for people
// who hold the link (e.g. the two sides of a finished swap).
const INDEXABLE = ['available', 'reserved'];

const SCHEMA_CONDITION = { new: 'NewCondition', like_new: 'UsedCondition', good: 'UsedCondition', fair: 'UsedCondition' };

function itemName(item) {
  // "Other" / "N/A" brands never make it into the shared title.
  const brand = /^(other|n\/a)$/i.test(String(item.brand || '').trim()) ? '' : item.brand;
  return [brand, item.model].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || 'Item';
}

function productJsonLd(item, pageUrl) {
  const price = Number(item.price) || 0;
  // A listing that is only open to swaps has no price to declare.
  if (!item.is_giveaway && !(price > 0)) return '';
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: itemName(item),
    url: pageUrl,
    offers: {
      '@type': 'Offer',
      url: pageUrl,
      price: item.is_giveaway ? 0 : price,
      priceCurrency: 'AED',
      availability: 'https://schema.org/' + (item.status === 'available' ? 'InStock' : 'LimitedAvailability'),
    },
  };
  const photos = (Array.isArray(item.photos) ? item.photos : []).filter((p) => /^https:\/\//.test(String(p)));
  if (photos.length) data.image = photos.slice(0, 4);
  if (item.category) data.category = item.category;
  if (SCHEMA_CONDITION[item.condition]) data.offers.itemCondition = 'https://schema.org/' + SCHEMA_CONDITION[item.condition];
  // "<" escaped: listing text must never close the script tag.
  return '<script type="application/ld+json">' + JSON.stringify(data).replace(/</g, '\\u003c') + '</script>';
}

function buildTags(item, pageUrl, image) {
  const name = itemName(item);
  const price = item.is_giveaway ? 'Free gift' : (item.price ? 'AED ' + Number(item.price).toLocaleString('en-US') : 'Open to swaps');
  const where = item.emirate || item.city || 'UAE';
  const cond = CONDITION[item.condition] || null;
  const title = name + ' — ' + price + ' · ' + where + ' · Swappo';
  const desc = [price, cond, where].filter(Boolean).join(' · ') + ' — swap, buy or gift it on Swappo, the UAE\'s first barter community.';
  return { title, desc, image: image || LOGO, pageUrl, name };
}

// Replacements go through functions: a "$&" typed in a listing stays plain text.
function swap(html, re, value) { return html.replace(re, () => value); }

function noindex(html) {
  return swap(html, /<meta name="robots" content="[^"]*">/i, '<meta name="robots" content="noindex, follow">');
}

function rewriteHead(html, t) {
  let h = html;
  h = swap(h, /<title>[^<]*<\/title>/i, '<title>' + esc(t.title) + '</title>');
  h = swap(h, /<meta name="description" content="[^"]*">/i, '<meta name="description" content="' + esc(t.desc) + '">');
  h = swap(h, /<link rel="canonical" href="[^"]*">/i, '<link rel="canonical" href="' + esc(t.pageUrl) + '">');
  h = swap(h, /<meta property="og:title" content="[^"]*">/i, '<meta property="og:title" content="' + esc(t.title) + '">');
  h = swap(h, /<meta property="og:description" content="[^"]*">/i, '<meta property="og:description" content="' + esc(t.desc) + '">');
  h = swap(h, /<meta property="og:url" content="[^"]*">/i, '<meta property="og:url" content="' + esc(t.pageUrl) + '">');
  return h;
}

function rewriteItem(html, t, item) {
  let h = rewriteHead(html, t);
  h = swap(h, /<meta property="og:type" content="[^"]*">/i, '<meta property="og:type" content="product">');
  h = swap(h, /<meta property="og:image" content="[^"]*">/i,
    '<meta property="og:image" content="' + esc(t.image) + '">' +
    '<meta property="og:image:secure_url" content="' + esc(t.image) + '">' +
    '<meta name="twitter:image" content="' + esc(t.image) + '">' +
    '<meta name="twitter:title" content="' + esc(t.title) + '">' +
    '<meta name="twitter:description" content="' + esc(t.desc) + '">');
  h = swap(h, /(<h1 class="product-title" id="product-title">)[^<]*(<\/h1>)/i,
    '<h1 class="product-title" id="product-title">' + esc(t.name) + '</h1>');
  if (!INDEXABLE.includes(item.status)) return noindex(h);
  return swap(h, /<\/head>/i, productJsonLd(item, t.pageUrl) + '</head>');
}

// ── Translated heads ─────────────────────────────────────────
// English lives in the static pages. The body is translated by js/i18n.js,
// which reads the same ?lang= parameter.
const RTL = ['ar', 'ur'];
const HEADS = {
  '/': {
    fr: ['Swappo UAE | Échanger, acheter, vendre et donner aux Émirats', 'Échange ce que tu n\'utilises plus avec des gens partout aux Émirats. Publie gratuitement sur Swappo pour échanger, acheter, vendre ou donner à Dubaï, Abu Dhabi, Sharjah et ailleurs.'],
    ar: ['Swappo الإمارات | بادل واشترِ وبِع وأهدِ أغراضك المستعملة', 'بادل ما لم تعد تحتاج إليه مع أشخاص في جميع أنحاء الإمارات. انشر أغراضك مجاناً على Swappo للمبادلة أو الشراء أو البيع أو الإهداء في دبي وأبوظبي والشارقة وغيرها.'],
    ur: ['Swappo UAE | استعمال شدہ اشیاء کا تبادلہ، خرید، فروخت اور تحفہ', 'جو چیزیں آپ کے کام کی نہیں رہیں، ان کا UAE بھر کے لوگوں سے تبادلہ کریں۔ دبئی، ابوظہبی، شارجہ اور دیگر شہروں میں تبادلے، خرید، فروخت یا تحفے کے لیے Swappo پر مفت اشتہار لگائیں۔'],
    ru: ['Swappo ОАЭ | Обмен, покупка, продажа и дарение вещей', 'Обменивайте ненужные вещи с людьми по всем ОАЭ. Размещайте объявления на Swappo бесплатно: обмен, покупка, продажа и дарение в Дубае, Абу-Даби, Шардже и других городах.'],
  },
  '/pages/catalogue.html': {
    fr: ['Swap Market : objets d\'occasion à échanger ou acheter aux Émirats | Swappo', 'Électronique, meubles, vêtements, livres et autres objets d\'occasion à échanger, à acheter ou à recevoir en cadeau à Dubaï, Abu Dhabi, Sharjah et partout aux Émirats.'],
    ar: ['Swap Market: أغراض مستعملة للمبادلة أو الشراء في الإمارات | Swappo', 'تصفّح الإلكترونيات والأثاث والملابس والكتب وغيرها من الأغراض المستعملة للمبادلة أو الشراء أو الحصول عليها هديةً في دبي وأبوظبي والشارقة وجميع أنحاء الإمارات.'],
    ur: ['Swap Market: UAE میں تبادلے یا خریداری کے لیے استعمال شدہ اشیاء | Swappo', 'دبئی، ابوظہبی، شارجہ اور UAE بھر میں استعمال شدہ الیکٹرانکس، فرنیچر، کپڑے، کتابیں اور دیگر اشیاء دیکھیں۔ تبادلہ کریں، خریدیں یا تحفے میں حاصل کریں۔'],
    ru: ['Swap Market: вещи для обмена и покупки в ОАЭ | Swappo', 'Электроника, мебель, одежда, книги и другие подержанные вещи: обменять, купить или получить в подарок в Дубае, Абу-Даби, Шардже и по всем ОАЭ.'],
  },
  '/pages/giveaway.html': {
    fr: ['Objets gratuits aux Émirats | Gift Corner de Swappo', 'Découvre ce que des gens donnent gratuitement à Dubaï, Abu Dhabi, Sharjah et partout aux Émirats, et donne ce que tu n\'utilises plus.'],
    ar: ['أغراض مجانية في الإمارات | Gift Corner من Swappo', 'اكتشف ما يقدّمه الناس مجاناً في دبي وأبوظبي والشارقة وجميع أنحاء الإمارات، وأهدِ ما لم تعد تستخدمه.'],
    ur: ['UAE میں مفت اشیاء | Swappo کا Gift Corner', 'دیکھیں کہ دبئی، ابوظہبی، شارجہ اور UAE بھر میں لوگ کیا کچھ مفت دے رہے ہیں، اور جو چیزیں آپ استعمال نہیں کرتے وہ کسی کو دے دیں۔'],
    ru: ['Вещи даром в ОАЭ | Gift Corner от Swappo', 'Посмотрите, что люди отдают бесплатно в Дубае, Абу-Даби, Шардже и по всем ОАЭ, и отдайте то, чем больше не пользуетесь.'],
  },
  '/pages/pricing.html': {
    fr: ['Tarifs : annonces gratuites et Swappo Pro | Swappo', 'Publie, échange, achète et vends gratuitement sur Swappo. Swappo Pro coûte 29 AED par mois et ajoute des boosts, plus de demandes de cadeaux et zéro publicité.'],
    ar: ['الأسعار: إعلانات مجانية وSwappo Pro | Swappo', 'انشر وبادل واشترِ وبِع مجاناً على Swappo. يكلّف Swappo Pro مبلغ 29 درهماً شهرياً ويضيف تعزيزات للإعلانات وطلبات هدايا أكثر وتصفّحاً بلا إعلانات تجارية.'],
    ur: ['قیمتیں: مفت اشتہارات اور Swappo Pro | Swappo', 'Swappo پر مفت اشتہار لگائیں، تبادلہ کریں، خریدیں اور بیچیں۔ Swappo Pro کی قیمت 29 درہم ماہانہ ہے، جس میں بوسٹس، تحفوں کی زیادہ درخواستیں اور اشتہارات سے پاک استعمال شامل ہے۔'],
    ru: ['Цены: бесплатные объявления и Swappo Pro | Swappo', 'Размещайте, обменивайте, покупайте и продавайте на Swappo бесплатно. Swappo Pro стоит 29 AED в месяц: продвижение объявлений, больше заявок на подарки и без рекламы.'],
  },
  '/pages/studio.html': {
    fr: ['Swappo Studio | Des films dont votre enfant est le héros', 'Des films personnalisés dont votre enfant est le héros, à ouvrir avec un QR code ou une affiche encadrée. Créés aux Émirats par Swappo.'],
    ar: ['Swappo Studio | أفلام بطلها طفلكم', 'أفلام مخصّصة بطلها طفلكم، تُفتح برمز QR أو بملصق مؤطَّر. من إنتاج Swappo في الإمارات.'],
    ur: ['Swappo Studio | فلمیں جن کا ہیرو آپ کا بچہ ہے', 'خاص آپ کے بچے کے لیے بنی فلمیں جن کا ہیرو وہ خود ہے، QR کوڈ یا فریم شدہ پوسٹر سے کھلتی ہیں۔ متحدہ عرب امارات میں Swappo کی پیشکش۔'],
    ru: ['Swappo Studio | Фильмы, где ваш ребёнок — главный герой', 'Персональные фильмы, где главный герой — ваш ребёнок. Открываются по QR-коду или с постера в раме. Сделано в ОАЭ, Swappo.'],
  },
};

function rewriteLang(html, path, lang) {
  const [title, desc] = HEADS[path][lang];
  const h = rewriteHead(html, { title, desc, pageUrl: SITE + path + '?lang=' + lang });
  // Everything else on <html> stays (class="studio" carries the Studio colours).
  return h.replace(/<html([^>]*)>/i, (_, attrs) => '<html lang="' + lang + '" dir="' + (RTL.includes(lang) ? 'rtl' : 'ltr') + '"' + attrs.replace(/\s(lang|dir)="[^"]*"/gi, '') + '>');
}

// ── Swappo Studio: closed to visitors until the launch ──
// On swappo.ae its pages, films and images answer 404, and the public pages
// keep their Studio parts (button, entrance, links) inside an HTML comment:
// <!--studio: … :studio-->. They come out of it only for people allowed in:
//   - everybody on Vercel previews, which are already protected;
//   - whoever opened /pages/studio.html?studio_key=<STUDIO_PREVIEW_KEY> once;
//   - everybody when STUDIO_OPEN=1. (Once launched for good, remove the comment
//     marks from the pages: they can then be served without this rewrite.)
const STUDIO_PATH = /^\/(pages\/studio|f\/|assets\/studio\/|video\/studio|js\/studio|css\/swappo-studio|docs\/STUDIO)/;
// Never for the public, even after the launch: our guide and the WhatsApp test page.
const STUDIO_INTERNAL = /^\/(docs\/STUDIO|pages\/studio-whatsapp)/;
const STUDIO_HOSTS = ['/', '/index.html', '/pages/catalogue.html', '/pages/giveaway.html', '/pages/terms.html', '/pages/privacy.html'];
const STUDIO_LANDING = '/pages/studio.html';

function studioKey() {
  const key = process.env.STUDIO_PREVIEW_KEY || '';
  return key.length >= 24 ? key : null;
}
function studioAllowed(req, internal) {
  const where = process.env.VERCEL_ENV;
  if (where === 'preview' || where === 'development' || (process.env.STUDIO_OPEN === '1' && !internal)) return true;
  const key = studioKey();
  return !!key && (req.headers.get('cookie') || '').split(/;\s*/).includes('swp_studio=' + encodeURIComponent(key));
}
function studioGate(req, url) {
  const key = studioKey();
  if (key && url.searchParams.get('studio_key') === key) {
    url.searchParams.delete('studio_key');
    return new Response(null, { status: 302, headers: {
      location: url.pathname + url.search, 'cache-control': 'no-store',
      'set-cookie': 'swp_studio=' + encodeURIComponent(key) + '; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax',
    } });
  }
  if (studioAllowed(req, STUDIO_INTERNAL.test(url.pathname))) return undefined;
  return new Response('<!DOCTYPE html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Swappo</title><p>Page not found. <a href="/">Swappo</a></p>', {
    status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}
// After the launch the entrance page is open to Google, with a head per language.
async function studioLanding(url) {
  const html = await staticPage(url, STUDIO_LANDING);
  if (!html) return undefined;
  const lang = url.searchParams.get('lang') || '';
  const open = swap(html, /<meta name="robots" content="[^"]*">/i, '<meta name="robots" content="index, follow">');
  return htmlResponse(Object.hasOwn(HEADS[STUDIO_LANDING], lang) ? rewriteLang(open, STUDIO_LANDING, lang) : open, 'studio-open');
}
function showStudio(html) { return html.replace(/<!--studio:([\s\S]*?):studio-->/g, (_, inner) => inner); }

// The static page itself, fetched with our own UA so this middleware passes it through.
async function staticPage(url, path, cookie) {
  // Never follow a redirect: on protected previews it leads to Vercel's login page.
  const page = await fetch(new URL(path === '/' ? '/index.html' : path, url.origin), { headers: { 'user-agent': RENDERER_UA, ...(cookie ? { cookie } : {}) }, redirect: 'manual' });
  return page.status === 200 ? page.text() : null;
}

function htmlResponse(html, tag) {
  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=300, s-maxage=900',
      'x-swappo-og': tag,
    },
  });
}

export default async function middleware(req) {
  const url = new URL(req.url);
  const path = url.pathname;
  const ua = req.headers.get('user-agent') || '';
  if (STUDIO_PATH.test(path)) {                              // before anything a visitor could fake
    const closed = studioGate(req, url);
    if (closed || process.env.STUDIO_OPEN !== '1' || path !== STUDIO_LANDING || ua.includes(RENDERER_UA)) return closed;
    try { return await studioLanding(url); } catch (_) { return undefined; }
  }
  if (ua.includes(RENDERER_UA)) return;

  try {
    if (path !== '/pages/product.html') {
      const lang = url.searchParams.get('lang') || '';
      if (STUDIO_HOSTS.includes(path) && studioAllowed(req)) {
        // The cookie opens protected previews; the answer is for this person only.
        const page = await staticPage(url, path, req.headers.get('cookie'));
        if (!page) return;
        const html = showStudio(page), home = path === '/index.html' ? '/' : path;
        const res = htmlResponse(HEADS[home] && Object.hasOwn(HEADS[home], lang) ? rewriteLang(html, home, lang) : html, 'studio');
        res.headers.set('cache-control', 'private, no-store');
        return res;
      }
      if (!HEADS[path] || !Object.hasOwn(HEADS[path], lang)) return; // English → static file
      const html = await staticPage(url, path);
      return html ? htmlResponse(rewriteLang(html, path, lang), 'lang') : undefined;
    }

    const id = (url.searchParams.get('id') || '').trim();
    if (!id) return; // the page itself redirects to the Swap Market
    const item = UUID.test(id) ? await fetchItem(id) : null;
    const html = await staticPage(url, path);
    if (!html) return;
    if (!item) return htmlResponse(noindex(html), 'gone');
    const pageUrl = SITE + path + '?id=' + encodeURIComponent(id);
    return htmlResponse(rewriteItem(html, buildTags(item, pageUrl, await pickImage(item)), item), 'item');
  } catch (_) {
    return; // any failure → serve the static page as before
  }
}
