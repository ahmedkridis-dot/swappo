/* ============================================
   Swappo Studio — films, lengths, options and prices. THE ONLY PLACE TO EDIT THEM.

   Read by the pages (script tag) and by the payment function
   (supabase/functions/studio imports this very file). After a price change:
   1. bump VERSION in sw.js   2. publish the site   3. redeploy the function.
   Until both are up to date the function refuses the order instead of
   charging an amount the parent did not see.
   ============================================ */
globalThis.STUDIO_CATALOG = {
  // 'demo' : the order is simulated in the browser, nothing is sent or charged.
  // 'open' : real orders, through the "studio" function and Stripe.
  sales: 'demo',
  // While false, prices carry the "trial price" label.
  pricesFinal: false,

  // Prices in AED, per film in HD. onSale: true puts a length back in the shop:
  // with two or more, the pages show the lengths again by themselves.
  lengths: [
    { id: 'short',  minutes: 5,  price: 199, onSale: true },
    { id: 'medium', minutes: 10, price: 599, onSale: false },   // price to review first
    { id: 'long',   minutes: 15, price: 849, onSale: false }    // price to review first
  ],
  // Option: the HD film upscaled to 4K on request, in AED, per film.
  price4k: 40,
  // Framed poster with home delivery in the UAE, in AED, per film.
  framePrice: 149,

  // Titles and summaries: studio_film_<id> and studio_film_<id>_d in js/i18n/*.js.
  // poster: an image in /assets/studio/ — without it a plain colour is shown.
  // print: the 2:3 picture of the printed poster, when it differs from the card.
  // Titles printed on the poster: studio_p_<id> (two lines, separated by |).
  // season: shown apart, with its label; remove the film from the list off season.
  films: [
    { id: 'key', poster: '/assets/studio/key.webp' },
    { id: 'guardian', poster: '/assets/studio/guardian.webp' },
    { id: 'moon', poster: '/assets/studio/moon.webp' },
    { id: 'dino', poster: '/assets/studio/dino.webp' },
    { id: 'lanterns', season: 'ramadan', poster: '/assets/studio/lanterns.webp', print: '/assets/studio/lanterns-poster.webp', excerpt: true }
  ],
  maxFilms: 5,

  sold: function () { return this.lengths.filter(function (l) { return l.onSale; }); },

  // Total in AED, or null when something in the order does not exist.
  total: function (order) {
    var self = this;
    var len = this.sold().filter(function (l) { return l.id === order.length; })[0];
    var films = Array.isArray(order.films) ? order.films : [];
    var known = films.every(function (id, i) {
      return films.indexOf(id) === i && self.films.some(function (f) { return f.id === id; });
    });
    if (!len || !known || !films.length || films.length > this.maxFilms) return null;
    return films.length * (len.price + (order.uhd ? this.price4k : 0) + (order.frame ? this.framePrice : 0));
  }
};
