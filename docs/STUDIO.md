# Swappo Studio : mise en service et suivi

Films personnalisés vendus par Swappo. Pages : `pages/studio.html`, `studio-order.html`, `studio-track.html` (page privée du parent) et `/f/<code>` (page ouverte par le QR code, adresse imprimée : elle ne change jamais).

## Où changer quoi
- **Films, durées, option 4K, prix** : `js/studio-catalog.js`, lu par les pages et par la fonction de paiement. Après un changement de prix : `VERSION` dans `sw.js`, mise en ligne, puis redéploiement de la fonction `studio`.
- **4K** : agrandie à partir du film HD, seulement si `with_4k` est vrai sur la commande.
- **Affiche d'un film** : image dans `assets/studio/`, puis `poster: '/assets/studio/…'` dans le catalogue.
- **Affiche imprimée** : même image (ou `print:`, au format 2:3, si celle de la carte est différente). Titre en deux lignes : `studio_p_<id>` dans les 5 langues. Le prénom du client et le petit QR code en bas à droite sont posés par `poster()` dans `js/studio.js`.
- **Images du cadre** : `room-near.webp` et `room-wall.webp`, rendues dans Blender avec une feuille blanche ; l'affiche est posée dessus. Changer de cadre = refaire ces deux images avec le cadre réellement livré (script : `/mnt/project-files/swappo-studio/cadre-3d/`).
- **Couleur** : haut de `css/swappo-studio.css`. Violet nuit par défaut ; `class="studio studio-orange"` remet l'orange. `?tone=orange` et `?tone=violet` servent à comparer.
- **Textes** : clés `studio_*` dans `js/i18n/*.js`. Le texte de l'accord parental est `studio_t_consent` ; s'il change, changer aussi `CONSENT_VERSION` dans `js/studio-track.js` et dans `supabase/functions/studio/index.ts`.

## Accès avant le lancement
`middleware.js` répond 404 sur swappo.ae pour toutes les pages Studio. Les boutons et liens des pages publiques sont dans des commentaires `<!--studio: … :studio-->`. Les aperçus Vercel, déjà protégés, montrent tout.
- `STUDIO_PREVIEW_KEY` (Vercel, 24 caractères au moins) : ouvrir une fois `/pages/studio.html?studio_key=…` donne l'accès pendant 30 jours sur cet appareil.
- `STUDIO_OPEN=1` (Vercel) : ouvert à tous.

## Mise en service, dans cet ordre
Chaque étape touche la production : il faut l'accord d'Ahmed.
1. Appliquer `supabase/migrations/063_studio_orders.sql` (fait le 1er janvier 2027), puis `064_studio_4k.sql` (pas encore fait).
2. Déployer la fonction : `supabase functions deploy studio --no-verify-jwt`.
3. Essai sans argent réel : secret `STUDIO_STRIPE_KEY` = clé **de test** Stripe, endpoint Stripe de test vers `/functions/v1/studio` (événements `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `charge.refunded`), secret `STUDIO_WEBHOOK_SECRET`. Passer `sales: 'open'` dans le catalogue sur la branche de test et payer avec 4242 4242 4242 4242.
4. Ventes réelles : même endpoint en mode réel, nouveau `STUDIO_WEBHOOK_SECRET`, retirer `STUDIO_STRIPE_KEY` (la clé de Swappo Pro est alors utilisée) et mettre `STUDIO_OPEN=1` dans les secrets de la fonction. Sans ce dernier, elle refuse tout paiement réel.
5. Ouvrir les pages : `STUDIO_OPEN=1` sur Vercel, ou retirer les marques de commentaire. Retirer alors `noindex` de `studio.html`, puis l'ajouter à `api/sitemap.js` et à `middleware.js`.

À régler avant l'étape 4 : accord d'un juriste sur les photos d'enfants, partie Studio des conditions et de la confidentialité, prix définitifs (`pricesFinal: true`), taille maximale des fichiers Supabase (un film de 15 minutes peut dépasser la limite de l'offre actuelle ; `video_path` accepte aussi une adresse `https://` d'un autre hébergeur).

## Suivre une commande
Table `studio_orders`, colonne `status`. Le parent reçoit un email aux étapes marquées ✉.

| Statut | Ce que cela veut dire | Qui fait avancer |
|---|---|---|
| `pending` | paiement commencé (effacé après 7 jours) | Stripe |
| `paid` ✉ | payé, photos attendues | le parent |
| `photos` | photos dans `studio-photos/<id commande>/` ; `character_note` = retouche demandée | nous |
| `character` ✉ | image dans `studio-media`, chemin dans `character_path` | le parent |
| `production` | personnage validé | nous |
| `ready` ✉ | films dans `studio-media`, chemin dans `studio_films.video_path` | nous |
| `delivered` | cadre livré | nous |
| `refunded` | remboursé entièrement dans Stripe, le QR code n'ouvre plus le film | Stripe |

Remplir `character_path` ou `video_path` **avant** de changer le statut, car l'email part au changement. Ne jamais mettre de photo ni de prénom d'enfant dans le dépôt, qui est public.

## Tests
`deno test --no-lock --no-check --node-modules-dir=none -A supabase/tests/studio.test.ts`
