// Vercel Serverless Function — swappo.ae/sitemap.xml
//
// Lists the public pages (with their language versions) and every live
// listing, read from Supabase with the public key shipped in js/supabase.js.
// Route: vercel.json rewrites /sitemap.xml → /api/sitemap
//
// No lastmod on listings: items.updated_at also moves when someone views the
// item, and Google ignores dates it cannot trust.

const SUPABASE_URL = 'https://cbhdjqionkvqiflmqchu.supabase.co';
const ANON_KEY = 'sb_publishable_aNOfDT5NUGDTN0HH5-uLuA_b58nEslu';
const SITE = 'https://www.swappo.ae';
const PAGE_SIZE = 1000;
const MAX_ITEMS = 45000; // a sitemap holds 50,000 addresses at most

// Same list as HEADS in middleware.js and the hreflang tags of these pages.
const LANGS = ['fr', 'ar', 'ur', 'ru'];
const TRANSLATED = ['/', '/pages/catalogue.html', '/pages/giveaway.html', '/pages/pricing.html'];
const ENGLISH = [
  '/pages/impact.html', '/pages/transport.html', '/pages/support.html',
  '/pages/terms.html', '/pages/privacy.html', '/pages/cookies.html', '/pages/legal.html',
];

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

function translatedUrls(path) {
  const base = SITE + path;
  const versions = [['en', base]].concat(LANGS.map((l) => [l, base + '?lang=' + l]));
  const links = versions.concat([['x-default', base]])
    .map(([l, u]) => '<xhtml:link rel="alternate" hreflang="' + l + '" href="' + esc(u) + '"/>').join('');
  return versions.map(([, u]) => '<url><loc>' + esc(u) + '</loc>' + links + '</url>');
}

function itemUrl(item) {
  const photo = Array.isArray(item.photos) && /^https:\/\//.test(String(item.photos[0])) ? item.photos[0] : '';
  return '<url><loc>' + esc(SITE + '/pages/product.html?id=' + item.id) + '</loc>' +
    (photo ? '<image:image><image:loc>' + esc(photo) + '</image:loc></image:image>' : '') + '</url>';
}

async function fetchItems() {
  const all = [];
  while (all.length < MAX_ITEMS) {
    const r = await fetch(SUPABASE_URL + '/rest/v1/items?select=id,photos&status=eq.available&order=created_at.desc,id&limit=' + PAGE_SIZE + '&offset=' + all.length, {
      headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + ANON_KEY },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) throw new Error('items ' + r.status);
    const rows = await r.json();
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return all;
}

module.exports = async (req, res) => {
  let items;
  try {
    items = await fetchItems();
  } catch (e) {
    // Google keeps the previous sitemap and tries again later.
    console.error('[sitemap]', e);
    res.statusCode = 503;
    res.setHeader('Retry-After', '600');
    res.setHeader('Cache-Control', 'no-store');
    return res.end('Sitemap temporarily unavailable');
  }
  // Swappo Studio joins the list the day it opens (same switch as middleware.js).
  const translated = process.env.STUDIO_OPEN === '1' ? TRANSLATED.concat('/pages/studio.html') : TRANSLATED;
  const urls = [].concat(...translated.map(translatedUrls), ENGLISH.map((p) => '<url><loc>' + esc(SITE + p) + '</loc></url>'), items.map(itemUrl));
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  res.end('<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    urls.join('\n') + '\n</urlset>\n');
};
