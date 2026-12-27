# Publier Swappo sur l'App Store et Google Play

L'app est une coque Capacitor 8 (`ae.swappo.app`) qui ouvre https://www.swappo.ae/. Une mise à jour du site met donc l'app à jour ; on ne renvoie une version aux stores que si `ios/`, `android/`, `www/`, `capacitor.config.json` ou les plugins changent.

Le dépôt est **public** : aucune clé, aucun mot de passe, aucun keystore, aucun `google-services.json` dans un commit. Tout va dans GitHub → Settings → Secrets and variables → Actions.

## Ordre de mise en ligne

1. **Base de données** (avant de fusionner le code) : appliquer `058_block_and_report.sql`, puis `059_push_dispatch.sql`. Vérifier d'abord que les tables réelles (`users`, `items`, `swaps`, `messages`, `reports`, `notifications`, `push_tokens`) correspondent à ce que ces fichiers attendent.
2. Désigner la personne qui reçoit les signalements :
   `insert into public.moderators select id from public.users where email = '<email>';`
3. Fusionner la PR 2 (suppression de compte), dans l'ordre donné par `docs/ACCOUNT-DELETION.md`, puis la PR 3. En cas de conflit sur `sw.js`, garder la version la plus haute.
4. Déployer `push-fanout` : `supabase functions deploy push-fanout --no-verify-jwt`.
5. Créer les comptes et les secrets ci-dessous, puis lancer les builds.

## Secrets

### GitHub (Actions)
| Secret | Où le trouver |
|---|---|
| `APPLE_TEAM_ID` | developer.apple.com → Membership details |
| `APPLE_API_KEY_ID`, `APPLE_API_ISSUER_ID`, `APPLE_API_KEY_P8` | App Store Connect → Users and Access → Integrations → App Store Connect API, clé d'équipe avec le rôle **Admin**. Le fichier .p8 ne se télécharge qu'une fois ; coller son contenu entier. |
| `GOOGLE_SERVICES_JSON` | Firebase → Project settings → app Android `ae.swappo.app` → contenu du fichier |
| `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Clé d'envoi (upload key), voir plus bas |

### Supabase (Edge Functions → Secrets)
| Secret | Où le trouver |
|---|---|
| `APNS_KEY_ID`, `APNS_PRIVATE_KEY` | developer.apple.com → Keys → nouvelle clé avec « Apple Push Notifications service (APNs) » |
| `APNS_TEAM_ID` | le même Team ID que plus haut |
| `FCM_SERVICE_ACCOUNT` | Firebase → Project settings → Service accounts → Generate new private key, contenu du fichier JSON |

Sans ces secrets, tout le reste de l'app fonctionne ; seules les notifications push ne partent pas.

## iPhone

1. App Store Connect → Apps → + : bundle ID `ae.swappo.app` (à enregistrer d'abord dans Identifiers, avec Push Notifications).
2. GitHub → Actions → **iOS release (TestFlight)** → Run workflow. Le Mac de GitHub signe et envoie le build.
3. Tester avec TestFlight sur un vrai iPhone : connexion, photo, GPS, scanner QR, notification reçue et ouverte.
4. Remplir la fiche avec `docs/store/listing.md`, puis Submit for Review.

## Android

1. Créer la clé d'envoi, une seule fois, et la garder dans un gestionnaire de mots de passe :
   `keytool -genkeypair -v -keystore upload.jks -alias swappo -keyalg RSA -keysize 2048 -validity 10000`
   puis `base64 -w0 upload.jks` pour le secret. Avec Play App Signing, Google garde la vraie clé de signature et une clé d'envoi perdue se remplace.
2. Play Console → Create app, puis Actions → **Android build** → Run workflow, et télécharger l'artefact `android-app` : le fichier `.aab` est celui à envoyer.
3. Commencer par le canal Internal testing, tester sur un vrai téléphone, puis Production.

## Choix à connaître

- **Aucun achat dans l'app.** Pro et les boosts sont des services numériques : Apple et Google exigent leur propre système de paiement. L'app ne montre donc ni prix, ni bouton d'achat, ni lien vers la page Pro (`js/app-shell.js`). Le site garde Stripe.
- **iPhone seulement** (pas d'iPad), portrait. iOS 15 et plus ; Android 7 et plus, cible Android 16.
- **Nom.** « Swappo: Sell,buy & swap » (`com.swappo.app`, SWAPPO SRLS, Turin) existe déjà sur Google Play et l'App Store dans le même domaine. La fiche utilise donc « Swappo UAE ».
