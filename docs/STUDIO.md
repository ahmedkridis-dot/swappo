# Swappo Studio : mise en service et suivi

Films personnalisés vendus par Swappo. Pages : `pages/studio.html`, `studio-order.html`, `studio-track.html` (page privée du parent) et `/f/<code>` (page ouverte par le QR code, adresse imprimée : elle ne change jamais).

## Où changer quoi
- **Films, durées, option 4K, prix** : `js/studio-catalog.js`, lu par les pages et par la fonction de paiement. Après un changement de prix : `VERSION` dans `sw.js`, mise en ligne, puis redéploiement de la fonction `studio`.
- **4K** : agrandie à partir du film HD, seulement si `with_4k` est vrai sur la commande.
- **Film terminé** : seul un film marqué `ready: true` dans le catalogue peut être commandé (décision d'Ahmed, 2 janvier 2027). Les autres s'affichent « En préparation », et la fonction de paiement les refuse aussi. Quand un film est fini : `ready: true`, `VERSION` dans `sw.js`, mise en ligne, puis redéploiement de la fonction. Le film marqué `trial: true` reste commandable en test seulement. Ne pas ouvrir Studio tant qu'aucun film n'est prêt.
- **Affiche d'un film** : image dans `assets/studio/`, puis `poster: '/assets/studio/…'` dans le catalogue.
- **Affiche imprimée** : même image (ou `print:`, au format 2:3, si celle de la carte est différente). Titre en deux lignes : `studio_p_<id>` dans les 5 langues. Le prénom du client et le petit QR code en bas à droite sont posés par `poster()` dans `js/studio.js`.
- **Images du cadre** : `room-near.webp` et `room-wall.webp`, qualité photo, faites avec le modèle libre FLUX.2 klein 4B (licence Apache 2.0), cadre vide. La feuille y est redressée en rectangle 2:3 et l'affiche du client est posée dessus (`.st-hung`, en pourcentages). Changer de cadre = refaire ces deux images avec le cadre réellement livré (scripts et textes : `/mnt/project-files/swappo-studio/cadre-photo/`).
- **Règle** : toute image d'un personnage fait d'après un vrai enfant reste hors de ce dépôt public tant que le parent n'a pas signé son accord.
- **Couleur** : violet nuit, choisi par Ahmed le 2 janvier 2027. Réglée en haut de `css/swappo-studio.css` ; l'orange ne sert qu'aux boutons.
- **Textes** : clés `studio_*` dans `js/i18n/*.js`. Le texte de l'accord parental est `studio_t_consent` ; s'il change, changer aussi `CONSENT_VERSION` dans `js/studio-track.js` et dans `supabase/functions/studio/index.ts`.

## Accès avant le lancement
`middleware.js` répond 404 sur swappo.ae pour toutes les pages Studio, leurs images, vidéos, scripts et styles, et pour ce guide. Seuls les textes `studio_*` des dictionnaires restent lisibles dans `js/i18n/`. Les boutons et liens des pages publiques sont dans des commentaires `<!--studio: … :studio-->`. Les aperçus Vercel, déjà protégés, montrent tout.
- `STUDIO_PREVIEW_KEY` (Vercel, 24 caractères au moins) : ouvrir une fois `/pages/studio.html?studio_key=…` donne l'accès pendant 30 jours sur cet appareil.
- `STUDIO_OPEN=1` (Vercel) : ouvert à tous, sauf ce guide et la page d'essai WhatsApp, qui demandent toujours la clé.

## Parcours du parent
- Ce que le parent saisit reste dans l'onglet (`sessionStorage`, clé `studio-order`) pour survivre à un rechargement, et s'efface une fois la commande payée ou l'onglet fermé.
- Un film choisi sur la page d'accueil mène directement à « Qui est le héros ? ». Le total est sur le bouton dès le premier choix.
- La page de suivi se met à jour seule après le paiement et quand le parent y revient.

## Mise en service, dans cet ordre
Chaque étape touche la production : il faut l'accord d'Ahmed.
1. Appliquer `supabase/migrations/063_studio_orders.sql` (fait le 1er janvier 2027), puis `064_studio_4k.sql` (fait le 2 janvier 2027).
2. Déployer la fonction : `supabase functions deploy studio --no-verify-jwt` (version avec la 4K déployée le 2 janvier 2027 ; à refaire après chaque changement de prix).
3. Essai sans argent réel (en place depuis le 2 janvier 2027) : secret `STUDIO_STRIPE_KEY` = clé **de test** Stripe, endpoint Stripe de test vers `/functions/v1/studio` (événements `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `charge.refunded`), secret `STUDIO_WEBHOOK_SECRET`. Sur un aperçu Vercel, ouvrir `/pages/studio.html?test=card`, commander et payer avec 4242 4242 4242 4242, date future, code au choix. Le catalogue reste sur `sales: 'demo'`. Des images d'exemple partent à la place des photos.
4. Ventes réelles : même endpoint en mode réel, nouveau `STUDIO_WEBHOOK_SECRET`, retirer `STUDIO_STRIPE_KEY` (la clé de Swappo Pro est alors utilisée) et mettre `STUDIO_OPEN=1` dans les secrets de la fonction. Sans ce dernier, elle refuse tout paiement réel.
5. Ouvrir les pages : `STUDIO_OPEN=1` sur Vercel, puis redéployer. Le bouton, les liens, les parties Studio des conditions et de la confidentialité, l'ouverture à Google (`studio.html` en 5 langues) et le sitemap suivent tous ce seul réglage.

À régler avant l'étape 4 : accord d'un juriste sur les photos d'enfants, relecture de la partie Studio des conditions (17b) et de la confidentialité (11b), rédigées mais pas validées, règles de remboursement et délais de livraison (écrits nulle part sur le site), prix définitifs (`pricesFinal: true`), taille maximale des fichiers Supabase (un film de 15 minutes peut dépasser la limite de l'offre actuelle ; `video_path` accepte aussi une adresse `https://` d'un autre hébergeur).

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

## WhatsApp automatique
Fonction `studio-whatsapp` (textes en 5 langues dans `texts.ts`), tables `studio_wa` et `studio_wa_log` (migration 065). À chaque changement de statut, la base l'appelle, comme pour les emails. Sans les secrets `WA_…`, rien ne part et tout continue par email.

| Statut | Message au parent | Ce qu'il fait |
|---|---|---|
| `paid` | commande payée, bouton | accepte l'accord, signe avec son nom, envoie 3 à 5 photos → `photos` |
| `character` | image du personnage, deux boutons | valide → `production`, ou décrit la retouche → `photos` |
| `ready` | lien du film | regarde le film |

- Le prénom, l'image et le film ne partent que vers le compte WhatsApp qui a donné l'accord. Une personne sans commande Studio ne reçoit jamais de réponse automatique.
- Questions libres : Claude répond avec les seuls faits de la commande ; sinon un email part à contact@swappo.ae. Mots reconnus : STOP, SUPPRIMER (et leurs traductions).
- `character_path` : JPG ou PNG de moins de 5 Mo (limite de WhatsApp).
- Le texte d'accord est `consent` dans `texts.ts` ; s'il change, changer `CONSENT_VERSION` dans `index.ts`.
- **Ce qui n'est pas automatique** : fabriquer le personnage et le film. Quelqu'un remplit `character_path` ou `video_path`, puis change le statut.

Page d'essai : `/pages/studio-whatsapp.html#key=…` sur un aperçu Vercel. Elle joue toute la conversation sans téléphone, avec des images d'exemple.

Déploiement : la fonction en ligne importe ce dossier depuis GitHub, à un commit précis (le dépôt est public). `supabase functions deploy studio-whatsapp --no-verify-jwt` fonctionne aussi.

Brancher un numéro chez Meta :
1. Sur developers.facebook.com, créer une application « Connect with customers through WhatsApp ». Un numéro de test est fourni ; ajouter les téléphones d'essai à sa liste de destinataires.
2. Dans Business Settings, créer un utilisateur système (application et compte WhatsApp en « Full control »), puis son jeton permanent.
3. Secrets Supabase : `WA_TOKEN`, `WA_PHONE_ID`, `WA_ACCOUNT_ID`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN`.
4. Webhook : adresse `/functions/v1/studio-whatsapp`, même `WA_VERIFY_TOKEN`, champ `messages`.
5. Appeler la fonction avec `{ "action": "setup", "key": "…" }` : elle crée les modèles de messages chez Meta et donne leur état. Tant qu'un modèle n'est pas approuvé, le parent doit écrire le premier.
6. Ajouter un moyen de paiement dans Meta avant les ventes : au-delà de 1 000 réponses par mois, elles ne sont plus livrées sans lui.

## Tests
`deno test --no-lock --no-check --node-modules-dir=none -A supabase/tests/studio-whatsapp.test.ts`

`deno test --no-lock --no-check --node-modules-dir=none -A supabase/tests/studio.test.ts`
