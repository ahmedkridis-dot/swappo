/* ============================================
   Swappo Studio — films, lengths and prices. THE ONLY PLACE TO EDIT THEM.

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

  // Prices in AED, per film.
  lengths: [
    { id: 'short',  minutes: 5,  price: 349 },
    { id: 'medium', minutes: 10, price: 599 },
    { id: 'long',   minutes: 15, price: 849 }
  ],
  // Framed poster with home delivery in the UAE, in AED, per film.
  framePrice: 149,

  // Titles and summaries: studio_film_<id> and studio_film_<id>_d in js/i18n/*.js.
  // poster: an image in /assets/studio/ — without it a plain colour is shown.
  // season: shown apart, with its label; remove the film from the list off season.
  films: [
    { id: 'key', poster: '/assets/studio/key.webp' },
    { id: 'guardian', poster: '/assets/studio/guardian.webp' },
    { id: 'moon', poster: '/assets/studio/moon.webp' },
    { id: 'dino', poster: '/assets/studio/dino.webp' },
    { id: 'lanterns', season: 'ramadan', poster: '/assets/studio/lanterns.webp', excerpt: true }
  ],
  maxFilms: 5,

  // Total in AED, or null when something in the order does not exist.
  total: function (order) {
    var self = this;
    var len = this.lengths.filter(function (l) { return l.id === order.length; })[0];
    var films = Array.isArray(order.films) ? order.films : [];
    var known = films.every(function (id, i) {
      return films.indexOf(id) === i && self.films.some(function (f) { return f.id === id; });
    });
    if (!len || !known || !films.length || films.length > this.maxFilms) return null;
    return films.length * (len.price + (order.frame ? this.framePrice : 0));
  }
};
