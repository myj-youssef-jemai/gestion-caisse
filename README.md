# Gestion des dépenses

Application web Next.js : catégories, transactions (dépenses), revenus, statistiques, et authentification à deux rôles (ADMIN / USER).
Les données sont dans une base SQLite en fichier (`caisse.db`), sur notre serveur en production.
Montants TTC saisis et stockés avec 3 décimales.

## Démarrage

```bash
npm install
npm run db:migrate     # crée / met à jour la base SQLite (data/caisse.db)
npm run db:seed        # (facultatif) données de démonstration, uniquement si la base est vide
npm run dev            # http://localhost:3000
```

Le compte **ADMIN** est créé automatiquement à la première connexion à partir de `ADMIN_USERNAME` / `ADMIN_PASSWORD`
(uniquement s'il n'existe encore aucun administrateur ; ensuite, changez son mot de passe depuis l'interface ou l'API).

`.env.local` (voir `.env.example`) :

| Variable                            | Rôle                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------- |
| `DATABASE_URL`                      | Fichier de la base SQLite (`file:./data/caisse.db`)                               |
| `BACKUP_DIR`                        | Dossier des sauvegardes (`./data/Sauvegardes`) : affiche la page Sauvegardes      |
| `SESSION_SECRET`                    | Clé de signature des sessions (32+ caractères aléatoires)                         |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Compte administrateur par défaut                                                  |
| `NEXT_PUBLIC_CURRENCY`              | Devise d'affichage (TND par défaut)                                               |
| `NEXT_PUBLIC_TIME_ZONE`             | Fuseau de « aujourd'hui » (Africa/Tunis par défaut ; le serveur peut être en UTC) |

## Modules

| Module           | Fonctions                                                                                                                                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Catégories**   | Créer, modifier (couleur choisie dans un sélecteur type nuancier), lister, activer/désactiver (switch), supprimer (refusé si des transactions y sont liées). Export Excel, import Excel, modèle.               |
| **Transactions** | Catégorie active (liste avec recherche), date, montant TTC (3 décimales). Filtres période + catégorie, export de la sélection, import, modèle. Le total filtré s'affiche en gras en haut du tableau, à droite. |
| **Revenus**      | Date, montant TTC (3 décimales), note facultative. Filtre période, export, import, modèle.                                                                                                                     |
| **Statistiques** | Revenus, dépenses, résultat (revenus − dépenses) : courbe, barres, camemberts. Filtres période et catégorie ; les légendes sont cliquables pour masquer ou réafficher une série ou une catégorie.              |

Navigation : Statistiques, Catégories, Transactions, Revenus.

**Filtres de période** : dates à gauche, raccourcis **Aujourd'hui / Semaine (lundi → dimanche) / Mois / Année** à droite
(sur les statistiques, les dates s'appliquent avec le bouton « Appliquer »). **Pagination** des listes : 5 lignes par défaut,
au choix 5 / 10 / 20 / 50 (paramètres d'URL `page` et `size` pour transactions et revenus).

Imports : `.xlsx` ou `.csv`, **2 Mo maximum** (contrôlé dans le navigateur et sur le serveur), 5 000 lignes maximum,
aperçu et erreurs ligne par ligne avant confirmation. Les modèles contiennent une feuille d'instructions et
des listes de validation (catégories actives, dates, montants).

**Fichiers qui ne suivent pas le modèle** : les colonnes sont reconnues par leur intitulé (alias, y compris
approchants : « Date de l'opération », « Montant débité (DT) »…), même sous des lignes de titre. Si un champ
obligatoire n'est pas reconnu avec certitude, une étape de **correspondance des colonnes** s'affiche : pour chaque
champ attendu, l'utilisateur choisit la colonne du fichier (avec exemples de valeurs), indique si la 1re ligne
contient des en-têtes et le format des dates (JJ/MM ou MM/JJ, deviné automatiquement). La correspondance est
mémorisée dans le navigateur pour les imports suivants, et reste modifiable depuis l'aperçu.
Transactions : une **catégorie inconnue ou inactive** n'est pas rejetée ; l'aperçu regroupe ces valeurs
(« Achat MP » : 12 lignes) et propose de les associer à une catégorie active (avec suggestion quand le nom est
proche), de **créer la catégorie** (« + Créer la catégorie « Achat MP » ») ou de **réactiver** une catégorie
inactive, ou encore de les ignorer. Créations et réactivations ont lieu à la confirmation, dans la même transaction
que l'import (tout est annulé en cas d'erreur). Les associations vers une catégorie existante sont mémorisées.

## Authentification

- Interface : `/login` (connexion) et `/password` (modification du mot de passe, accessible à tous les rôles).
- Mot de passe : 8 caractères minimum, au moins une lettre et un chiffre. Haché avec bcrypt.
- Session : jeton signé (7 jours) en cookie `httpOnly`, ou en-tête `Authorization: Bearer <token>` pour l'API.
- Changer son mot de passe, être désactivé ou recevoir un nouveau mot de passe de l'admin coupe les sessions ouvertes.
- 8 tentatives de connexion échouées / 15 min par IP, comptées en base (conservées si le site redémarre).
- Chaque page et chaque action revérifie la session en base : un compte désactivé perd l'accès dès la page suivante.

La gestion des utilisateurs se fait **uniquement par l'API** (pas d'écran), réservée au rôle ADMIN.

### API

| Méthode | Route                                        | Corps JSON                                                        | Accès    |
| ------- | -------------------------------------------- | ----------------------------------------------------------------- | -------- |
| POST    | `/api/auth/login`                            | `{ username, password }` → `{ token, user }`                      | public   |
| POST    | `/api/auth/logout`                           | —                                                                 | public   |
| GET     | `/api/auth/me`                               | —                                                                 | connecté |
| POST    | `/api/auth/change-password`                  | `{ currentPassword, newPassword }` → `{ token }`                  | connecté |
| GET     | `/api/admin/users`                           | —                                                                 | ADMIN    |
| POST    | `/api/admin/users`                           | `{ username, password, role?, isActive?, mustChangePassword? }`   | ADMIN    |
| GET     | `/api/admin/users/:id`                       | —                                                                 | ADMIN    |
| PATCH   | `/api/admin/users/:id`                       | `{ username?, password?, role?, isActive?, mustChangePassword? }` | ADMIN    |
| POST    | `/api/admin/users/:id/disable`               | —                                                                 | ADMIN    |
| POST    | `/api/admin/users/:id/enable`                | —                                                                 | ADMIN    |
| POST    | `/api/admin/users/:id/force-password-change` | —                                                                 | ADMIN    |
| POST    | `/api/admin/users/:id/reset-password`        | `{ password, mustChangePassword? = true }`                        | ADMIN    |

Un utilisateur avec `mustChangePassword` est redirigé vers `/password` ; l'API lui répond `403 PASSWORD_CHANGE_REQUIRED`
(sauf `me`, `change-password`, `logout`). Garde-fous : un admin ne peut pas se désactiver ni retirer son propre rôle,
et il reste toujours au moins un admin actif.

Exemple : créer le compte de la cliente

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"<ADMIN_PASSWORD>"}' | jq -r .token)

curl -X POST http://localhost:3000/api/admin/users \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"username":"cliente","password":"Bienvenue2026","mustChangePassword":true}'
```

Exports / modèles (session requise) : `GET /api/{categories|transactions|revenues}/export` et `.../template`.
Filtres d'export : `from`, `to` (YYYY-MM-DD) et `category` (ID, transactions uniquement).

Secours en ligne de commande (mot de passe admin perdu) : `npm run user -- <identifiant> <mot-de-passe> [ADMIN|USER]`.

## Développement

```bash
npm run check          # lint + types + formatage + tests (ce que vérifie la CI GitHub)
npm test               # tests unitaires et d'intégration (Vitest) ; npm run test:watch en continu
npm run test:e2e       # parcours dans un vrai navigateur (Playwright), après npm run build
npm run format         # formate le code (Prettier, classes Tailwind triées)
```

- **Vitest** (`src/**/*.test.ts`) : règles métier, puis Server Actions et routes API appelées pour de vrai
  (requête Next simulée par `src/test/request.ts`). Chaque fichier de test a sa propre base SQLite temporaire,
  créée par les migrations : `data/caisse.db` n'est jamais touchée.
- **Playwright** (`e2e/`) : l'application compilée tourne sur le port 3200 avec une base dédiée (`e2e/.data`),
  remise à zéro avant chaque test ; ordinateur et mobile. En local, le Chrome installé est utilisé.

### Base de données : migrations

Le schéma (`src/db/schema.ts`) évolue par migrations versionnées dans `drizzle/` :

```bash
npm run db:generate -- --name <nom>   # après une modification du schéma : génère la migration SQL
npm run db:migrate                    # applique les migrations en attente (base de DATABASE_URL)
```

En production, les migrations en attente s'appliquent **au démarrage du site** (`src/instrumentation.ts`) :
rien à lancer à la main. Une base absente est créée au premier démarrage.

## Mise en production (notre serveur)

Le site tourne sur un VPS Ubuntu, depuis la branche `serveur-prod` : nginx + HTTPS devant, service systemd,
base `/var/lib/gestion-depenses/caisse.db`, sauvegarde chaque nuit (`scripts/backup.mjs`).

- Fichiers de configuration du serveur : `deploy/`.
- Installation pas à pas, depuis un Ubuntu neuf : `docs/installation-sur-ubuntu.md` (version courte) et
  `docs/installation-serveur.md` (version détaillée : sauvegardes, mise à jour, dépannage).
- Mise à jour : `git pull` puis `deploy/mettre-a-jour.sh` (copie de la base, compilation, redémarrage).

## Organisation

```
drizzle/                    migrations SQL versionnées
src/
  db/schema.ts              tables (montants en millièmes)
  lib/auth.ts               session, rôles, connexion, changement de mot de passe, admin par défaut
  lib/rate-limit.ts         limitation des tentatives de connexion
  lib/users-admin.ts        règles de gestion des utilisateurs (API admin)
  lib/queries.ts            requêtes (listes, filtres, statistiques)
  lib/excel-import.ts       lecture Excel & CSV, correspondance des colonnes, déroulé commun des imports
  lib/excel-export.ts       exports et modèles Excel
  lib/transaction-import.ts import des transactions (catégories à associer, créer ou réactiver)
  lib/limits.ts, import.ts  limites et types partagés navigateur / serveur
  components/import/        assistant d'import (fichier → colonnes → aperçu)
  components/ui/            composants d'interface génériques
  lib/backups.ts            sauvegardes : liste, création, import, restauration
  app/(app)/                pages : statistiques, transactions, revenus, catégories, sauvegardes, guide
  app/api/                  API auth, admin, sauvegardes, exports et modèles
  proxy.ts                  redirection vers /login sans session valide
  **/*.test.ts              tests, à côté du code testé
scripts/                    sauvegarde de nuit, création de compte, données de démonstration, icônes
deploy/                     serveur : systemd, nginx, configuration, mise à jour
e2e/                        tests de bout en bout (Playwright)
docs/                       documentation technique et guides d'installation
```
