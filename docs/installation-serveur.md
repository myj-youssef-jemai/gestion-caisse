# Installation du site sur notre serveur

Ce guide installe le site sur **notre propre serveur** (un VPS sous Ubuntu), avec la base de données dans un
**fichier `caisse.db`** sur le disque du serveur. Le code installé est celui de la branche **`serveur-prod`**.

Version courte, pour une installation avec une base vide : [installation-sur-ubuntu.md](installation-sur-ubuntu.md).

Il a été **répété en entier** sur **Ubuntu 24.04 LTS** (01/12/2026) et sur **Ubuntu 26.04 LTS** (02/12/2026), en WSL sur
notre PC : installation, import des données, HTTPS, sauvegarde, redémarrage du serveur, mise à jour et restauration.
Les commandes ci-dessous sont celles qui ont fonctionné, à l'identique sur les deux versions (y compris avec `sudo-rs`
et les commandes système `uutils` d'Ubuntu 26.04).

Les fichiers de configuration utilisés sont dans le dossier [`deploy/`](../deploy) du projet.

---

## Sommaire

- [Vue d'ensemble](#vue-densemble)
- [0. Ce qu'il faut avant de commencer](#0-ce-quil-faut-avant-de-commencer)
- [1. Première connexion et sécurité de base](#1-première-connexion-et-sécurité-de-base)
- [2. Logiciels nécessaires](#2-logiciels-nécessaires)
- [3. Utilisateur et dossiers de l'application](#3-utilisateur-et-dossiers-de-lapplication)
- [4. Récupérer le code](#4-récupérer-le-code)
- [5. Configuration](#5-configuration)
- [6. Les données](#6-les-données)
- [7. Services et première mise en ligne](#7-services-et-première-mise-en-ligne)
- [8. nginx, nom de domaine et HTTPS](#8-nginx-nom-de-domaine-et-https)
- [9. Sauvegardes](#9-sauvegardes)
- [10. Vérifications finales](#10-vérifications-finales)
- [11. Mettre à jour le site](#11-mettre-à-jour-le-site)
- [12. Opérations courantes](#12-opérations-courantes)
- [13. Dépannage](#13-dépannage)

---

## Vue d'ensemble

```
 Téléphone / PC de la cliente
            │  https://depenses.exemple.tn
            ▼
 ┌─────────────────────────────── VPS Ubuntu ───────────────────────────────┐
 │  nginx (ports 80 et 443, certificat HTTPS)                               │
 │     │  transmet la vraie adresse IP du visiteur                          │
 │     ▼                                                                    │
 │  Site Next.js (service gestion-depenses, 127.0.0.1:3000, utilisateur     │
 │  « gestion »)  ──►  /var/lib/gestion-depenses/caisse.db                  │
 │                                                                          │
 │  Chaque nuit à 2 h : sauvegarde ──► /var/lib/gestion-depenses/Sauvegardes│
 └──────────────────────────────────────────────────────────────────────────┘
```

| Où | Quoi |
|---|---|
| `/opt/gestion-depenses` | Le code du site (clone du dépôt GitHub) |
| `/etc/gestion-depenses/env` | La configuration et les secrets (lisible seulement par l'utilisateur `gestion`) |
| `/var/lib/gestion-depenses/caisse.db` | **Les données** |
| `/var/lib/gestion-depenses/Sauvegardes` | Les sauvegardes |
| `/etc/systemd/system/gestion-depenses*.{service,timer}` | Démarrage automatique du site, sauvegarde de chaque nuit |
| `/etc/nginx/sites-available/gestion-depenses` | Réception des visiteurs, HTTPS |

---

## 0. Ce qu'il faut avant de commencer

1. **Un VPS sous Ubuntu 24.04 LTS ou 26.04 LTS** (les deux sont testées), chez OVH, Hetzner, Scaleway ou un
   hébergeur tunisien.
   - **2 Go de mémoire minimum** : la compilation du site en a besoin. Avec 1 Go, ajouter de la mémoire d'échange
     (étape 1.5).
   - 1 processeur et 20 Go de disque suffisent largement pour une cliente.
   - Choisir un hébergeur qui facture à l'heure : un essai raté coûte quelques centimes.
2. **L'adresse IP du serveur** et l'accès **root** par SSH, donnés par l'hébergeur. De préférence avec une **clé
   SSH** plutôt qu'un mot de passe : on la donne à l'hébergeur à la création du serveur.
3. **Un nom de domaine** (ex. `depenses.exemple.tn`), dont nous pouvons modifier les enregistrements DNS.
4. Sur notre PC : le projet, et le fichier `.db` à reprendre s'il y a des données existantes (étape 6).

Toutes les commandes ci-dessous se tapent **sur le serveur**, connecté en `root`, sauf mention « **sur notre PC** ».

---

## 1. Première connexion et sécurité de base

**1.1 Se connecter** (sur notre PC, dans le terminal de VS Code ou PowerShell) :

```bash
ssh root@ADRESSE_IP_DU_SERVEUR
```

**1.2 Mettre le système à jour** :

```bash
apt update && apt upgrade -y
```

**1.3 Fuseau horaire de Tunis** (heure des journaux et de la sauvegarde de nuit) :

```bash
timedatectl set-timezone Africa/Tunis
```

**1.4 Pare-feu** : seuls SSH (22), HTTP (80) et HTTPS (443) sont ouverts.

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
ufw status
```

**1.5 Seulement si le serveur a moins de 2 Go de mémoire** : 2 Go de mémoire d'échange, sinon la compilation
peut échouer.

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

**1.6 Mises à jour de sécurité automatiques** (en général déjà actives sur Ubuntu) :

```bash
apt install -y unattended-upgrades && dpkg-reconfigure -f noninteractive unattended-upgrades
```

---

## 2. Logiciels nécessaires

```bash
apt install -y curl ca-certificates git nginx sqlite3
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt install -y nodejs
node --version     # doit afficher v24.x
```

- **nginx** reçoit les visiteurs et gère le HTTPS.
- **Node.js 24** fait tourner le site (même version que sur notre PC).
- **sqlite3** permet de regarder la base en cas de besoin.

---

## 3. Utilisateur et dossiers de l'application

Le site tourne sous un utilisateur dédié, `gestion`, **jamais en root**. Si le site était un jour attaqué,
l'attaquant n'aurait accès qu'à ses propres dossiers.

```bash
useradd --system --create-home --shell /usr/sbin/nologin gestion
install -d -o gestion -g gestion -m 755 /opt/gestion-depenses
install -d -o gestion -g gestion -m 700 /var/lib/gestion-depenses /var/lib/gestion-depenses/Sauvegardes
install -d -o root -g gestion -m 750 /etc/gestion-depenses
```

---

## 4. Récupérer le code

Le dépôt GitHub est privé. Le serveur y accède avec une **clé de déploiement** : elle ne permet que de **lire**
ce dépôt-là, rien d'autre.

**4.1 Créer la clé sur le serveur** :

```bash
sudo -u gestion ssh-keygen -t ed25519 -N "" -f /home/gestion/.ssh/id_ed25519 -C "serveur gestion-depenses"
cat /home/gestion/.ssh/id_ed25519.pub
```

**4.2 La déclarer sur GitHub** : dépôt `Gestion-de-caisse` → **Settings** → **Deploy keys** → **Add deploy key**.
Titre : « Serveur », coller la ligne affichée (elle commence par `ssh-ed25519`). **Ne pas** cocher « Allow write
access ».

**4.3 Cloner le dépôt** :

```bash
sudo -u gestion git clone -b serveur-prod git@github.com:faresld99/Gestion-de-caisse.git /opt/gestion-depenses
```

À la question « Are you sure you want to continue connecting », répondre `yes`.

---

## 5. Configuration

**5.1 Copier le modèle** :

```bash
install -o gestion -g gestion -m 600 /opt/gestion-depenses/deploy/env.exemple /etc/gestion-depenses/env
```

**5.2 Générer le secret des sessions** et le mettre dans le fichier :

```bash
sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=$(openssl rand -base64 48 | tr -d '\n')|" /etc/gestion-depenses/env
```

**5.3 Mot de passe de l'administrateur** : ouvrir le fichier et remplacer `ADMIN_PASSWORD` (au moins
8 caractères, en pratique bien plus).

```bash
nano /etc/gestion-depenses/env
```

Dans nano : modifier la ligne, puis **Ctrl+O**, **Entrée** pour enregistrer, et **Ctrl+X** pour quitter.

Ce compte est créé **à la première connexion**, et **seulement si la base ne contient encore aucun administrateur**.
Si nous reprenons une base existante (étape 6, cas B), elle contient déjà les comptes : cette ligne ne sert alors à
rien.

Le fichier contient des secrets : il appartient à `gestion`, droits `600`, et n'est **jamais** copié ailleurs.

---

## 6. Les données

### Cas A : partir d'une base vide

Rien à faire : la base est créée au premier démarrage, avec toutes ses tables. Le compte administrateur de
l'étape 5.3 est créé à la première connexion.

### Cas B : reprendre une base existante (fichier `.db`)

Par exemple une sauvegarde téléchargée depuis la page **Sauvegardes**.

**6.1 Sur notre PC**, envoyer le fichier sur le serveur :

```powershell
scp C:\Users\eladi\Desktop\donnees.db root@ADRESSE_IP_DU_SERVEUR:/root/
```

**6.2 Sur le serveur**, le mettre en place :

```bash
systemctl stop gestion-depenses 2>/dev/null || true
cd /var/lib/gestion-depenses
[ -f caisse.db ] && mv caisse.db Sauvegardes/avant-restauration-$(date +%Y-%m-%d-%H%M%S).db
install -o gestion -g gestion -m 600 /root/donnees.db caisse.db
```

Si une base existait déjà, elle est mise de côté dans les sauvegardes au lieu d'être écrasée.

Une fois le site en ligne, on peut aussi importer un fichier `.db` directement depuis le site :
page **Sauvegardes** → **Importer une sauvegarde**.

---

## 7. Services et première mise en ligne

**7.1 Installer les services** (le site, et la sauvegarde de chaque nuit) :

```bash
cp /opt/gestion-depenses/deploy/gestion-depenses.service \
   /opt/gestion-depenses/deploy/gestion-depenses-sauvegarde.service \
   /opt/gestion-depenses/deploy/gestion-depenses-sauvegarde.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable gestion-depenses
systemctl enable --now gestion-depenses-sauvegarde.timer
```

**7.2 Compiler et démarrer** avec le script de mise à jour (le même que pour toutes les mises à jour) :

```bash
bash /opt/gestion-depenses/deploy/mettre-a-jour.sh
```

Il installe les dépendances, compile (environ une minute), puis démarre le site. Il doit se terminer par
**« Site en ligne. »**

Au démarrage, le site **crée ou met à jour la base tout seul** (migrations).

---

## 8. nginx, nom de domaine et HTTPS

**8.1 Configurer nginx**, en remplaçant `depenses.exemple.tn` par notre nom de domaine :

```bash
sed "s/DOMAINE/depenses.exemple.tn/" /opt/gestion-depenses/deploy/nginx.conf > /etc/nginx/sites-available/gestion-depenses
ln -sf /etc/nginx/sites-available/gestion-depenses /etc/nginx/sites-enabled/gestion-depenses
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```

`nginx -t` doit répondre « test is successful ».

Cette configuration transmet au site la **vraie adresse IP** de chaque visiteur, en écrasant celle qu'un visiteur
pourrait inventer. Le blocage après plusieurs mots de passe faux en dépend.

**8.2 Pointer le nom de domaine vers le serveur** : chez le fournisseur du nom de domaine, créer un
enregistrement **A** : nom `depenses` (ou `@` pour le domaine nu), valeur **l'adresse IP du serveur**. La prise
en compte prend de quelques minutes à quelques heures. Pour vérifier, **sur notre PC** :

```powershell
nslookup depenses.exemple.tn
```

La réponse doit être l'adresse IP du serveur.

**8.3 Certificat HTTPS gratuit (Let's Encrypt)**, une fois le nom de domaine actif :

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d depenses.exemple.tn --redirect -m NOTRE_EMAIL --agree-tos --no-eff-email
```

Certbot ajoute le HTTPS à la configuration nginx, redirige `http://` vers `https://` et **renouvelle le
certificat tout seul**. Pour vérifier le renouvellement :

```bash
certbot renew --dry-run
```

**Le HTTPS est obligatoire** : sans lui, le cookie de connexion n'est pas accepté et personne ne peut se connecter.

---

## 9. Sauvegardes

### Dans le site : la page Sauvegardes

Le site a une page **Sauvegardes** (menu de gauche juste après Revenus ; sur téléphone,
icône en haut de l'écran). Tout compte connecté peut :

- voir la liste des sauvegardes (automatiques, manuelles, avant restauration, avant mise à jour, importées) ;
- **créer** une sauvegarde ;
- **télécharger** une sauvegarde : la cliente garde ainsi une copie chez elle, **hors du serveur** ;
- **restaurer** ou **importer** une sauvegarde : les données actuelles sont d'abord sauvegardées
  (« Avant restauration »), puis remplacées en une seule opération (tout ou rien), sans arrêter le site.
  Tout le monde doit ensuite se reconnecter ;
- **supprimer** une sauvegarde.

La page apparaît dès que `BACKUP_DIR` est défini dans `/etc/gestion-depenses/env` (c'est le cas avec le modèle).

### Sur le serveur (automatique)

Chaque nuit à 2 h, le service `gestion-depenses-sauvegarde` copie la base dans
`/var/lib/gestion-depenses/Sauvegardes/sauvegarde-auto-AAAA-MM-JJ.db`. Les **30 plus récentes** sont gardées.
Si le serveur était éteint à 2 h, la sauvegarde est faite à son redémarrage.

Le script de mise à jour ajoute aussi une copie `avant-mise-a-jour-….db` avant chaque mise à jour. Celles-ci ne
sont pas supprimées automatiquement : faire le ménage de temps en temps.

Faire une sauvegarde tout de suite, et voir la liste :

```bash
systemctl start gestion-depenses-sauvegarde.service
ls -lh /var/lib/gestion-depenses/Sauvegardes
systemctl list-timers gestion-depenses-sauvegarde.timer
```

### Hors du serveur (indispensable)

Une sauvegarde qui reste sur le serveur disparaît avec lui si le disque meurt ou si le serveur est supprimé. Il faut
**une copie ailleurs**.

**Méthode simple, à faire chaque semaine, sur notre PC** :

```powershell
scp -r root@ADRESSE_IP_DU_SERVEUR:/var/lib/gestion-depenses/Sauvegardes C:\Users\eladi\Documents\Sauvegardes-serveur
```

**Méthode automatique, recommandée à terme** : envoyer chaque nuit les sauvegardes vers un stockage en ligne d'un
**autre** fournisseur (stockage « S3 », Google Drive…) avec l'outil `rclone`. À mettre en place le jour de
l'installation, une fois le stockage choisi.

### Vérifier qu'une sauvegarde est bonne

Une sauvegarde `.db` s'ouvre avec « DB Browser for SQLite », ou s'importe dans une installation de test
(Sauvegardes → Importer une sauvegarde). Le faire de temps en temps : une sauvegarde jamais vérifiée n'est pas une sauvegarde.

---

## 10. Vérifications finales

| Vérification | Comment | Résultat attendu |
|---|---|---|
| Services actifs | `systemctl is-active gestion-depenses nginx gestion-depenses-sauvegarde.timer` | `active` trois fois |
| Site en HTTPS | Ouvrir `https://depenses.exemple.tn` | Page de connexion, cadenas dans la barre d'adresse |
| Redirection | Ouvrir `http://depenses.exemple.tn` | Renvoie vers `https://` |
| Connexion et saisie | Se connecter, ajouter une dépense, l'exporter en Excel | Tout fonctionne |
| Téléphone | Ouvrir le site, menu → « Ajouter à l'écran d'accueil » | Icône avec notre logo, ouverture en plein écran |
| Redémarrage | `reboot`, attendre une minute, rouvrir le site | Le site revient tout seul |
| Sauvegarde | `ls -lh /var/lib/gestion-depenses/Sauvegardes` le lendemain | Un fichier `sauvegarde-auto-` du jour |

---

## 11. Mettre à jour le site

Après avoir poussé une nouvelle version sur GitHub (branche `serveur-prod`) :

```bash
sudo -u gestion git -C /opt/gestion-depenses pull
bash /opt/gestion-depenses/deploy/mettre-a-jour.sh
```

Le script :

1. arrête le site et copie la base (`avant-mise-a-jour-….db`) ;
2. affiche la version du code installée ;
3. installe les dépendances et compile ;
4. redémarre le site, qui applique tout seul les migrations de la base.

Le site est indisponible **environ une minute** : faire les mises à jour en dehors des heures d'utilisation.

Si les fichiers de `deploy/` ont changé (services, nginx), les recopier comme aux étapes 7.1 et 8.1, puis
`systemctl daemon-reload` ou `systemctl reload nginx`.

---

## 12. Opérations courantes

**Voir ce que fait le site (journal en direct, Ctrl+C pour quitter)** :

```bash
journalctl -u gestion-depenses -f
```

**Redémarrer le site** :

```bash
systemctl restart gestion-depenses
```

**Créer un compte, ou réinitialiser un mot de passe oublié** (le compte est aussi réactivé) :

```bash
cd /opt/gestion-depenses
sudo -u gestion bash -c "set -a && . /etc/gestion-depenses/env && set +a && npm run --silent user -- IDENTIFIANT 'NouveauMotDePasse' USER"
```

(`ADMIN` au lieu de `USER` pour un compte administrateur.)

**Restaurer une sauvegarde** : le plus simple est la page **Sauvegardes** du site. En ligne de commande, si le
site ne démarre plus :

```bash
systemctl stop gestion-depenses
cd /var/lib/gestion-depenses
mv caisse.db Sauvegardes/avant-restauration-$(date +%Y-%m-%d-%H%M%S).db
install -o gestion -g gestion -m 600 Sauvegardes/sauvegarde-auto-AAAA-MM-JJ.db caisse.db
systemctl start gestion-depenses
```

La base actuelle est mise de côté avant d'être remplacée : une erreur de manipulation se rattrape.

**Regarder la base** (lecture) :

```bash
sqlite3 -readonly /var/lib/gestion-depenses/caisse.db "select count(*) from transactions;"
```

**Place disque restante** :

```bash
df -h /
```

---

## 13. Dépannage

| Symptôme | Cause probable | Que faire |
|---|---|---|
| `mettre-a-jour.sh` s'arrête pendant la compilation, « Killed » | Pas assez de mémoire | Ajouter la mémoire d'échange (étape 1.5) et relancer |
| « Le site ne répond pas » à la fin de la mise à jour | Erreur au démarrage | `journalctl -u gestion-depenses -n 50` |
| Page « 502 Bad Gateway » | nginx fonctionne mais le site est arrêté | `systemctl status gestion-depenses`, puis le journal |
| La connexion ne fonctionne pas (retour à la page de connexion) | Site ouvert en `http://` | Utiliser `https://` ; vérifier le certificat (étape 8.3) |
| Tout le monde est bloqué après quelques mots de passe faux | nginx ne transmet pas la vraie adresse IP | Vérifier les lignes `X-Forwarded-For` / `X-Real-IP` de la configuration nginx |
| `git pull` : « Permission denied (publickey) » | Clé de déploiement absente ou supprimée de GitHub | Refaire l'étape 4.2 |
| `certbot` échoue | Le nom de domaine ne pointe pas encore vers le serveur | Attendre, vérifier avec `nslookup` (étape 8.2) |
| `database is locked` dans le journal | Un autre programme écrit dans la base | Fermer l'autre programme (ex. une session `sqlite3` sans `-readonly`) |
| Pas de sauvegarde du jour | Minuteur inactif ou erreur | `systemctl list-timers` et `journalctl -u gestion-depenses-sauvegarde -n 20` |
