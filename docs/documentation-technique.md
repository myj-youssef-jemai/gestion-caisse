# Gestion des dépenses — Documentation technique

Architecture, base de données, sécurité, sauvegardes et exploitation.

Application de suivi des dépenses et des revenus : catégories, import et export Excel / CSV, statistiques,
sauvegardes, comptes à deux rôles. Le site tourne sur notre serveur (VPS Ubuntu), avec une base SQLite en
fichier (`caisse.db`). Branche du dépôt : `serveur-prod`.

Mise à jour : 4 décembre 2026 (version 0.2.1).
Il est versionné avec le code : toute évolution de l'architecture doit le mettre à jour dans le même commit.

Documents liés :

- [installation-sur-ubuntu.md](installation-sur-ubuntu.md) : installation sur un Ubuntu neuf, version courte ;
- [installation-serveur.md](installation-serveur.md) : installation détaillée, sauvegardes, mise à jour, dépannage.

---

## Sommaire

1. [Vue d'ensemble](#1-vue-densemble)
2. [Architecture applicative](#2-architecture-applicative)
3. [Base de données](#3-base-de-données)
4. [Authentification et sécurité](#4-authentification-et-sécurité)
5. [Import et export de fichiers](#5-import-et-export-de-fichiers)
6. [Statistiques et interface](#6-statistiques-et-interface)
7. [Sauvegardes](#7-sauvegardes)
8. [Déploiement et exploitation](#8-déploiement-et-exploitation)
9. [Qualité : tests et vérifications](#9-qualité--tests-et-vérifications)
10. [Limites connues et pistes d'évolution](#10-limites-connues-et-pistes-dévolution)

---

## 1. Vue d'ensemble

L'application permet à une personne (ou à une petite équipe) de suivre l'argent qui entre et qui sort : les
**dépenses** (appelées « transactions ») rangées par **catégorie**, et les **revenus**. La page Statistiques
calcule le résultat (revenus moins dépenses) sur la période choisie.

### Ce que fait l'application

- **Catégories** : créer, modifier (nom, couleur), activer / désactiver, supprimer (refusé si des transactions
  y sont liées).
- **Transactions** : date, catégorie active, montant TTC à 3 décimales. Filtres par période et par catégorie,
  total de la sélection, pagination.
- **Revenus** : date, montant TTC, note facultative.
- **Statistiques** : indicateurs comparés à la période précédente, courbe du résultat, barres revenus /
  dépenses, camemberts par catégorie.
- **Import / export** : fichiers `.xlsx` et `.csv`, modèles téléchargeables, reconnaissance automatique ou
  manuelle des colonnes.
- **Sauvegardes** : automatiques chaque nuit, manuelles, téléchargement, import, restauration.
- **Comptes** : deux rôles (ADMIN, USER), changement de mot de passe, gestion des utilisateurs par API.
- **Guide d'utilisation** : une vidéo et un résumé écrit par chapitre, dans l'application.
- **Téléphone** : affichage adapté, installation sur l'écran d'accueil (icône, plein écran).

### Choix techniques en une phrase

Une seule application Next.js qui fait à la fois l'interface et le serveur, une base SQLite accessible via
Drizzle ORM dans un simple fichier sur le serveur, des montants stockés en **entiers** pour éviter les erreurs
d'arrondi, et une sécurité vérifiée à **chaque** accès aux données.

### Technologies

| Rôle | Outil | Pourquoi |
|---|---|---|
| Framework | Next.js 16 (App Router), React 19 | Pages serveur, Server Actions et routes API dans un seul projet |
| Langage | TypeScript | Types partagés entre base, serveur et interface |
| Style | Tailwind CSS 4 | Interface rapide à construire, thème clair / sombre |
| Base de données | SQLite (fichier) via `@libsql/client` | Pas de serveur de base à administrer ; une sauvegarde est un fichier |
| Accès aux données | Drizzle ORM + drizzle-kit | Schéma typé, migrations versionnées |
| Validation | zod 4 | Contrôle des entrées côté serveur |
| Sessions | jose (JWT HS256) + bcryptjs | Jetons signés, mots de passe hachés |
| Fichiers | ExcelJS, PapaParse | Lecture et écriture de `.xlsx` et `.csv` |
| Graphiques | Recharts 3 | Courbes, barres et camemberts |
| Tests | Vitest, Playwright | Tests unitaires, tests de bout en bout dans un navigateur |

---

## 2. Architecture applicative

Toute requête passe d'abord par le **proxy**, puis par l'un des trois points d'entrée serveur, qui s'appuient
sur la logique métier et la base.

```
   Navigateur (ordinateur, téléphone)         Client API (curl, scripts)
   composants client (*-view.tsx)             en-tête Authorization: Bearer
                 │                                       │
                 ▼                                       ▼
   ┌───────────────────────────────────────────────────────────────────────┐
   │ proxy.ts : vérifie la signature du jeton de session (sans la base)    │
   │            pas de jeton valide → /login (pages) ou 401 (API)          │
   └───────────────────────────────────────────────────────────────────────┘
          │                         │                            │
          ▼                         ▼                            ▼
   Pages serveur              Server Actions               Routes API
   page.tsx                   actions.ts                   app/api/**
   lisent la base             saisie, suppression,         auth, admin, exports,
   (lib/queries.ts)           import, sauvegardes          modèles, sauvegardes
          │                         │                            │
          └─────────────┬───────────┴────────────────────────────┘
                        ▼
   Logique métier (src/lib) : auth, users-admin, queries, stats, excel-import,
   transaction-import, backups, config, format, dates, periods
                        │
                        ▼
   Drizzle ORM + libSQL ──► fichier caisse.db
```

### Les trois façons de parler au serveur

| Mécanisme | Utilisé pour | Exemple |
|---|---|---|
| **Pages serveur** (`page.tsx`) | Lire les données au chargement d'une page | Liste des transactions filtrée et paginée |
| **Server Actions** (`actions.ts`) | Écrire depuis l'interface | `saveTransaction`, `commitTransactionImport`, `restoreBackupAction` |
| **Routes API** (`app/api`) | Accès par jeton, fichiers à télécharger, gestion des comptes | `POST /api/auth/login`, `GET /api/transactions/export` |

### Séparation serveur / client

Chaque écran suit le même modèle : `page.tsx` (composant serveur) lit la base et prépare les données, puis les
transmet à `*-view.tsx` (composant client), qui gère la liste, les boîtes de dialogue et les interactions. Les
formulaires de saisie ont leur propre fichier (`transaction-form.tsx`, `revenue-form.tsx`,
`category-form.tsx`).

Les secrets et l'accès à la base ne quittent jamais le serveur : les modules sensibles importent `server-only`,
ce qui fait échouer la compilation s'ils sont importés par erreur côté navigateur.

### Organisation du code

```
src/
  app/(app)/            pages protégées : statistiques, listes, sauvegardes, guide
  app/api/              auth, admin (utilisateurs), exports et modèles, sauvegardes
  app/login, password/  connexion, changement de mot de passe
  app/manifest.ts       installation sur l'écran d'accueil d'un téléphone
  proxy.ts              contrôle d'accès à l'entrée
  instrumentation*.ts   migrations au démarrage (production)
  components/           interface : ui/, charts/, import/, filtres, navigation
  db/                   schema.ts (tables), index.ts (connexion)
  lib/                  logique métier et utilitaires (voir ci-dessous)
deploy/                 site sur notre serveur : systemd, nginx, configuration, mise à jour
drizzle/                migrations SQL versionnées
scripts/                sauvegarde de nuit, création de compte (secours), démonstration, icônes
e2e/                    tests de bout en bout
docs/                   documentation
```

Modules principaux de `src/lib` :

| Module | Rôle |
|---|---|
| `config.ts` | Réglages lus dans l'environnement (fichier de la base, dossier des sauvegardes) |
| `auth.ts`, `session-token.ts`, `rate-limit.ts`, `password.ts` | Connexion, sessions, blocage après échecs, règle des mots de passe |
| `users-admin.ts` | Gestion des comptes |
| `queries.ts` | Lectures : listes filtrées et paginées, totaux, séries des statistiques |
| `stats.ts`, `periods.ts` | Calculs de la page Statistiques ; périodes et période précédente |
| `excel-import.ts`, `transaction-import.ts`, `excel-export.ts` | Lecture des fichiers importés, association des catégories, fichiers Excel générés |
| `backups.ts` | Sauvegardes : liste, création, import, restauration |
| `format.ts`, `dates.ts`, `limits.ts` | Montants, dates (fuseau de l'activité), limites partagées navigateur / serveur |

---

## 3. Base de données

La base contient **cinq tables**. Le schéma est décrit en TypeScript dans `src/db/schema.ts`. Les migrations SQL
qui en découlent sont versionnées dans `drizzle/`.

```
 ┌─────────────────────┐   ┌──────────────────┐        ┌──────────────────────┐
 │ users               │   │ categories       │ 1    N │ transactions         │
 │ id (PK)             │   │ id (PK)          │◄───────┤ id (PK)              │
 │ username (unique)   │   │ name (unique)    │        │ category_id (FK)     │
 │ password_hash       │   │ color #RRGGBB    │        │ date AAAA-MM-JJ      │
 │ role ADMIN | USER   │   │ is_active        │        │ amount_millis        │
 │ is_active           │   └──────────────────┘        └──────────────────────┘
 │ must_change_password│   ┌──────────────────┐        ┌──────────────────────┐
 │ session_version     │   │ revenues         │        │ login_attempts       │
 │ last_login_at       │   │ id (PK)          │        │ key (PK) adresse IP  │
 └─────────────────────┘   │ date             │        │ failures             │
                           │ amount_millis    │        │ reset_at             │
                           │ note             │        └──────────────────────┘
                           └──────────────────┘
 users, categories, transactions et revenues ont aussi created_at et updated_at.
```

Seule `transactions` référence une autre table (`categories`, en `ON DELETE RESTRICT`).

### Décisions de conception

- **Montants en millièmes.** 12,345 est stocké `12345` (entier). Les calculs et les sommes restent exacts :
  aucun nombre à virgule flottante. La conversion se fait uniquement à l'affichage et à la saisie (3 décimales,
  comme le dinar tunisien).
- **Dates en texte ISO** (`AAAA-MM-JJ`). SQLite n'a pas de vrai type date ; ce format se trie et se compare
  correctement comme du texte. « Aujourd'hui » est calculé dans le fuseau de l'activité
  (`NEXT_PUBLIC_TIME_ZONE`, `Africa/Tunis` par défaut), y compris sur un serveur en UTC.
- **Catégories désactivées, pas effacées.** Une catégorie inactive disparaît des listes de saisie mais reste
  attachée à ses anciennes transactions. Impossible de supprimer une catégorie utilisée.
- **Index** : `tx_date_idx`, `tx_category_date_idx` et `rev_date_idx` accélèrent les filtres par période et les
  statistiques.
- **`session_version`** (table `users`) : compteur qui invalide d'un coup toutes les sessions d'un utilisateur
  (section 4).
- **`login_attempts`** : échecs de connexion par adresse IP, en base pour survivre à un redémarrage du site
  (section 4).

### Modifier le schéma

1. Modifier `src/db/schema.ts`.
2. `npm run db:generate` : génère la migration SQL dans `drizzle/`, à relire puis à commiter avec le code.
3. Appliquer la migration :
   - développement : `npm run db:migrate` ;
   - serveur : **automatique** au démarrage du site (`src/instrumentation.ts`).
4. Si la migration ajoute une table : l'ajouter à la restauration des sauvegardes (`DATA_TABLES` ou
   `NOT_RESTORED` dans `src/lib/backups.ts`). Un test échoue tant que ce n'est pas fait.

### Connexion

`src/db/index.ts` lit `DATABASE_URL` (`file:./data/caisse.db` par défaut) et refuse de démarrer si ce n'est pas un
fichier (`file:…`). Une écriture attend jusqu'à 5 s qu'une autre se termine au lieu d'échouer aussitôt
(« database is locked »). Au premier démarrage en production, la base est créée par les migrations. En
développement, le client est conservé entre deux rechargements à chaud.

---

## 4. Authentification et sécurité

### Déroulement d'une connexion

1. L'utilisateur envoie identifiant et mot de passe. L'identifiant est reconnu **sans tenir compte des
   majuscules** (claviers de téléphone) ; l'identifiant exact reste prioritaire.
2. Le mot de passe est comparé au hachage **bcrypt** (coût 12). Si l'identifiant n'existe pas, la comparaison
   se fait quand même avec un hachage factice : le temps de réponse ne révèle pas quels comptes existent.
3. Si tout est valide, le serveur crée un **jeton JWT signé** (HS256, clé `SESSION_SECRET`, 7 jours) contenant
   l'identifiant, le rôle et la `session_version`.
4. Le jeton est posé dans un cookie `httpOnly`, `SameSite=Lax`, `Secure` en production. Les clients API peuvent
   l'envoyer à la place dans l'en-tête `Authorization: Bearer …`.

### Deux niveaux de vérification

| Niveau | Où | Ce qui est contrôlé |
|---|---|---|
| 1. Optimiste | `proxy.ts` | Signature et expiration du jeton, sans la base. Sans jeton valide : `/login` (pages) ou 401 (API) |
| 2. Complet | `requireUser()` / `authenticateApi()` dans chaque page, action et route | En base : compte existant et actif, `session_version` identique, changement de mot de passe non exigé |

Le premier niveau est rapide mais ne suffit pas : un jeton reste valide cryptographiquement jusqu'à son
expiration. Le second garantit qu'un compte désactivé, ou dont le mot de passe a changé, perd l'accès
immédiatement. Le layout n'étant pas réexécuté lors d'une navigation interne, la vérification est faite dans
chaque page et chaque action, pas seulement dans le layout.

### Invalidation des sessions

Changer son mot de passe, être désactivé, recevoir un nouveau mot de passe de l'administrateur ou restaurer une
sauvegarde incrémente `session_version` : tous les jetons émis avant sont refusés.

### Rôles et garde-fous

- **ADMIN** : accès aux routes `/api/admin/*` (créer, modifier, désactiver des comptes, forcer ou réinitialiser
  un mot de passe).
- **USER** : utilise l'application, peut changer son propre mot de passe.
- Un administrateur ne peut ni se désactiver ni retirer son propre rôle, et il reste **toujours** au moins un
  administrateur actif. Cette dernière règle est vérifiée dans l'ordre `UPDATE` lui-même : deux administrateurs
  qui se retirent leurs droits au même instant ne peuvent pas ne laisser aucun administrateur.
- `mustChangePassword` : l'utilisateur est redirigé vers `/password` tant qu'il n'a pas choisi un nouveau mot de
  passe (l'API répond 403).

### Autres protections

- **Mots de passe** : 8 à 128 caractères, au moins une lettre et un chiffre (`src/lib/password.ts`, partagé avec
  le script de secours).
- **Blocage après échecs** : 8 échecs par adresse IP en 15 minutes bloquent les tentatives suivantes. Le
  compteur est en base (`login_attempts`), donc conservé si le site redémarre. Derrière nginx,
  l'adresse vient de `X-Forwarded-For`, que nginx **écrase** avec la vraie adresse du visiteur
  (`deploy/nginx.conf`) : un visiteur ne peut pas en inventer une.
- Toutes les entrées des Server Actions et des API sont validées avec **zod** côté serveur.
- Les requêtes SQL passent par Drizzle (paramétrées) : pas d'injection SQL. Les rares requêtes SQL écrites à la
  main n'utilisent que des noms de tables fixes et des paramètres.
- **Sauvegardes** : un nom de sauvegarde ne peut désigner qu'un fichier `.db` du dossier des sauvegardes, jamais
  un chemin vers ailleurs ; un fichier importé doit être une base SQLite contenant les tables de l'application.
- **Secrets** : jamais versionnés (`.env*` ignorés, seul `.env.example` l'est). Changer `SESSION_SECRET`
  déconnecte tout le monde.

### Le compte administrateur par défaut

À la première connexion, si aucun administrateur n'existe, l'application le crée à partir de `ADMIN_USERNAME` et
`ADMIN_PASSWORD`. Ces variables ne servent qu'à cette création : une fois le compte créé, `ADMIN_PASSWORD` peut
être vidé.

Pour changer un mot de passe : la page `/password`, l'API, ou en secours
`npm run user -- <identifiant> '<mot de passe>' [ADMIN|USER]` (crée le compte ou réinitialise son mot de passe,
et le réactive).

---

## 5. Import et export de fichiers

Importer est la partie la plus délicate : les fichiers viennent de l'extérieur et ne respectent pas toujours le
modèle. Le principe : **aperçu d'abord, écriture ensuite**. Rien n'est enregistré avant la confirmation.

### Les trois étapes

| Étape | Ce qui se passe |
|---|---|
| 1. Fichier | Le fichier (`.xlsx` ou `.csv`, 2 Mo maximum, 5 000 lignes) est envoyé au serveur, qui le lit et renvoie un aperçu |
| 2. Correspondance | Si les colonnes ne sont pas reconnues avec certitude, l'utilisateur indique quelle colonne correspond à quel champ |
| 3. Aperçu | Lignes valides, erreurs ligne par ligne, valeurs à associer. Le bouton Importer écrit en base |

### Correspondance des colonnes

Le serveur cherche la ligne d'en-têtes dans les 20 premières lignes (les fichiers ont souvent un titre
au-dessus), puis associe chaque champ à une colonne par son intitulé : d'abord les alias exacts (« Date »,
« Montant TTC », « Rubrique », « Débit »…), ensuite une recherche approchante (« Date de l'opération »,
« Montant débité (DT) »). Pour un CSV, le séparateur est deviné (« ; » pour les exports Excel français). Si un
champ obligatoire n'est pas trouvé avec certitude, le formulaire de correspondance s'affiche avec des exemples
de valeurs. L'utilisateur peut aussi indiquer que la première ligne contient déjà des données, et choisir le
format de date (JJ/MM ou MM/JJ, deviné automatiquement). La correspondance est **mémorisée dans le navigateur**
pour les imports suivants.

### Correspondance des valeurs (catégories)

Pour les transactions, une catégorie inconnue ou inactive n'est **pas une erreur** : les lignes concernées sont
regroupées (« Achat MP » : 12 lignes) et l'utilisateur choisit pour chaque valeur :

- l'associer à une catégorie active existante (avec une suggestion quand le nom est proche) ;
- **créer** la catégorie à partir du nom du fichier ;
- **réactiver** la catégorie si elle existe mais est inactive ;
- ignorer ces lignes.

Les associations vers une catégorie existante sont mémorisées. Les créations et réactivations ne le sont pas :
elles modifient les données et doivent être confirmées à chaque fois.

### Écriture atomique

À la confirmation, `saveImportedTransactions` exécute tout dans **une seule transaction SQL** : création des
catégories (une seule par nom normalisé), réactivations, nouvelle vérification que chaque catégorie utilisée est
active, puis insertion des transactions par lots de 500. À la moindre erreur, tout est annulé.

### Pourquoi deux appels (aperçu puis validation)

Le navigateur renvoie à la validation les lignes de l'aperçu, mais le serveur **les revalide intégralement**
(zod, catégories encore actives, montants, dates). L'aperçu est un confort, jamais une garantie de confiance.

### Exports et modèles

Les routes `/api/{categories|transactions|revenues}/export` génèrent un `.xlsx` de la sélection affichée
(période, et catégorie pour les transactions), avec une ligne de total. Les routes `/template` fournissent un
modèle avec une feuille d'instructions et des listes de validation (catégories actives, dates, montants).

---

## 6. Statistiques et interface

### Calcul des statistiques

Les sommes et regroupements sont faits **en SQL** dans `src/lib/queries.ts` : la base additionne et regroupe,
seule la synthèse est envoyée à la page.

| Fonction | Rôle |
|---|---|
| `getPeriodTotals` | Revenus, dépenses et nombre d'opérations sur une période (et la période précédente) |
| `getEvolution` | Totaux par jour ou par mois, pour la courbe et les barres |
| `getExpenseByCategory` | Dépenses par catégorie, avec nombre d'opérations, pour le camembert |
| `getBalance` | Solde global depuis le début |

Les calculs qui suivent sont dans `src/lib/stats.ts`, testés séparément de l'affichage : périodes des graphiques
(jours ou mois sans mouvement compris, avec 0), résultat cumulé, variation par rapport à la période précédente
(relative à sa valeur absolue : un résultat qui passe de −100 à −50 progresse), marge.

### Périodes et filtres

Raccourcis **Aujourd'hui, Semaine (lundi → dimanche), Mois, Année**, ou dates libres. `src/lib/periods.ts` les
transforme en bornes de dates et calcule la période précédente de même durée. Les graphiques sont jour par jour,
sauf pour l'Année et les périodes libres de plus de 62 jours (mois par mois). Les listes de transactions et de revenus s'ouvrent sur la journée en cours.
La période, les filtres et la page vivent **dans l'adresse** : une vue filtrée se recharge ou se partage telle
quelle. Pagination : 5 lignes par défaut, au choix 5, 10, 20 ou 50.

### Graphiques

- Recharts pour la courbe, les barres et les camemberts. Les couleurs viennent des variables CSS du thème
  (clair / sombre). Les légendes sont cliquables pour masquer ou réafficher une série.
- L'infobulle du camembert est un composant maison (rang, montant, part, nombre d'opérations, moyenne, détail de
  la tranche « Autres »), affichée dans un portail en position fixe, limitée à l'écran.

### Interface

- Bibliothèque interne (`components/ui`) : bouton, carte, boîte de dialogue, champ, interrupteur,
  notifications, liste déroulante avec recherche. Les actions renvoient un `ActionResult`
  (`{ ok: true, message? }` ou `{ ok: false, error }`) : gestion d'erreurs uniforme.
- **Téléphone** : barre de navigation en bas, listes à la place des tableaux, accès aux sauvegardes en haut de
  l'écran. Le manifeste (`src/app/manifest.ts`) permet l'installation sur l'écran d'accueil, avec l'icône de
  l'application et une ouverture en plein écran. Des tests vérifient l'absence de débordement à 320 et 360 px.
- **Guide d'utilisation** (`/guide`) : une vidéo et un résumé écrit par chapitre (`src/lib/guide.ts`, vidéos dans
  `public/guide/`).
- `src/lib/format.ts` centralise l'affichage (devise `NEXT_PUBLIC_CURRENCY`, TND par défaut) et la saisie des
  montants : virgule ou point, 3 décimales au plus, conversion en millièmes.

---

## 7. Sauvegardes

Disponibles dès qu'un dossier de sauvegarde est défini (`BACKUP_DIR`). Une sauvegarde est une copie complète de
la base, au format SQLite.

| Type | Nom du fichier | Créée par |
|---|---|---|
| Automatique | `sauvegarde-auto-AAAA-MM-JJ.db` | Chaque nuit à 2 h (`scripts/backup.mjs`, minuteur systemd). 30 gardées |
| Manuelle | `manuelle-AAAA-MM-JJ-HH-MM-SS.db` | Bouton « Créer une sauvegarde » |
| Avant restauration | `avant-restauration-….db` | Automatiquement, avant toute restauration |
| Avant mise à jour | `avant-mise-a-jour-….db` | Script de mise à jour du serveur |
| Importée | `importee-….db` | Bouton « Importer une sauvegarde » |

### Copie cohérente

Les copies sont faites par `VACUUM INTO`, qui produit une base cohérente même pendant l'utilisation. Elles sont
écrites sous un nom provisoire puis renommées : une copie interrompue ne passe jamais pour une sauvegarde
complète.

### Restauration

Les données actuelles sont toujours sauvegardées d'abord (« Avant restauration ») : une erreur se rattrape.

Le site ne s'arrête pas. Une connexion dédiée rattache la sauvegarde, puis une seule transaction (tout ou rien)
vide les tables et y copie celles de la sauvegarde, vide `login_attempts` et fait monter `session_version`
au-dessus de toute valeur déjà signée : tout le monde doit se reconnecter. Seules les colonnes communes sont
copiées : une sauvegarde d'une version antérieure se restaure, la structure restant celle de la version installée.

### Hors de la machine

Une sauvegarde restée sur le serveur disparaît avec lui. Le bouton « Télécharger » permet de garder une copie
chez soi ; une copie régulière vers un autre emplacement est prévue
(voir [installation-serveur.md](installation-serveur.md), section 9).

---

## 8. Déploiement et exploitation

### Notre serveur

Un VPS Ubuntu (24.04 ou 26.04) : nginx (HTTPS Let's Encrypt) devant le site Next, qui tourne sous un utilisateur
dédié avec la base dans `/var/lib/gestion-depenses/caisse.db`. Démarrage automatique et sauvegarde de nuit par
systemd, mise à jour par `deploy/mettre-a-jour.sh` (copie de la base, compilation, redémarrage, migrations).
Le serveur installe la branche `serveur-prod` du dépôt. Procédure complète, répétée sur les deux versions
d'Ubuntu : [installation-serveur.md](installation-serveur.md).

### Variables d'environnement

| Variable | Rôle | Remarque |
|---|---|---|
| `DATABASE_URL` | Fichier de la base | `file:…` obligatoire ; `file:./data/caisse.db` par défaut |
| `SESSION_SECRET` | Clé de signature des sessions | 32 caractères minimum ; secret |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Premier compte administrateur | Utilisés à la création seulement |
| `BACKUP_DIR` | Dossier des sauvegardes | Active la page Sauvegardes |
| `NEXT_PUBLIC_CURRENCY` | Devise affichée | TND par défaut ; lue à la compilation |
| `NEXT_PUBLIC_TIME_ZONE` | Fuseau de « aujourd'hui » | `Africa/Tunis` par défaut ; lue à la compilation |

### Commandes utiles

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` / `start` | Compilation et lancement en mode production |
| `npm run db:generate` | Génère une migration après une modification du schéma |
| `npm run db:migrate` | Applique les migrations à la base de `DATABASE_URL` |
| `npm run db:seed` | Données de démonstration (base vide uniquement) |
| `npm run db:studio` | Interface visuelle de la base |
| `npm run user -- id mdp [ADMIN\|USER]` | Crée ou réinitialise un compte (secours) |
| `npm run check` | Lint, types, formatage et tests unitaires |
| `npm run test:coverage` | Tests unitaires avec mesure de la couverture |
| `npm run test:e2e` | Tests de bout en bout (après `npm run build`) |

### Organisation du travail

La branche `serveur-prod` est celle du serveur : une version n'y arrive qu'une fois vérifiée (CI verte), puis le
serveur la récupère (`git pull`) et l'installe (`deploy/mettre-a-jour.sh`).

---

## 9. Qualité : tests et vérifications

| Niveau | Outil | Ce qui est vérifié |
|---|---|---|
| Tests unitaires (162) | Vitest | Logique métier, actions, routes API, sauvegardes. Chaque fichier de test a sa propre base temporaire, jamais `data/caisse.db` |
| Bout en bout (24) | Playwright | Parcours réels dans un navigateur, sur ordinateur et téléphone (320 et 360 px) |
| Couverture | `@vitest/coverage-v8` | Code métier et serveur : 85,5 % des lignes. Un plancher fait échouer la vérification en cas de baisse |
| Statique | TypeScript, ESLint, Prettier | Types, règles de code, formatage |

Plusieurs tests protègent contre des oublis plutôt que contre des erreurs de calcul : une table absente de la
restauration, deux actions simultanées (suppressions, dernier administrateur), une copie de sauvegarde
interrompue.

### Intégration continue (GitHub Actions)

À chaque push sur `main` ou `serveur-prod`, et pour chaque pull request (Linux) : lint, types, formatage, tests
unitaires avec couverture, compilation, tests de bout en bout.

---

## 10. Limites connues et pistes d'évolution

- **Pas d'écran de gestion des comptes** : création, désactivation et réinitialisation passent par l'API ou par
  la ligne de commande.
- **Pas de journal des modifications** (qui a modifié quoi, et quand).
- **Une seule devise**, pas de multi-devise.
- **Pas de surveillance du serveur** : prévoir un service qui vérifie la disponibilité du site et prévient en
  cas de panne.
- Le blocage après échecs est **par adresse IP** : plusieurs personnes derrière la même connexion partagent le
  même compteur.
