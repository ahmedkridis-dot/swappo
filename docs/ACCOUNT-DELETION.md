# Suppression de compte

## Depuis le site ou l'app
My Swaps → Settings → **Delete my account**, taper `DELETE`, confirmer. C'est immédiat et définitif.
Le bouton appelle l'Edge Function `delete-account`, puis la migration `057_delete_account.sql` fait le travail en base.

| Effacé | Conservé |
|--------|----------|
| Connexion, profil, téléphone, sessions, jetons push | Les paiements (Pro, boosts), sur Stripe : 5 ans, obligation fiscale |
| Annonces, photos, stories, favoris, boxes | `account_deletions` : ancien identifiant, date, identifiant client Stripe. Ni nom, ni email, ni téléphone |
| Offres, deals, conversations (pour les deux membres), notes données et reçues, signalements | Les compteurs « Our Impact » (CO2, dons), sans lien avec la personne |

- L'abonnement Pro est annulé tout de suite sur Stripe, sans remboursement.
- Un deal en cours est annulé : les objets de l'autre membre redeviennent disponibles et il est prévenu.
- Si Stripe ou la base échoue, rien n'est effacé et la personne peut réessayer.
- Si le stockage des photos échoue, le dossier est repris toutes les heures.

## Demande reçue par email
Vérifier que l'email vient bien de l'adresse du compte, montrer le compte à Ahmed, attendre son « ok », puis :
```sql
select public.admin_delete_user('x@y.com');
```
Erreur `active_subscription` : annuler d'abord l'abonnement indiqué dans Stripe, puis relancer.

Contrôle : `select * from public.account_deletions where files_purged_at is null;` doit être vide une heure plus tard.

La modération n'utilise jamais cette fonction : un compte fautif est **fermé** (`docs/MODERATION.md`), pas supprimé.
