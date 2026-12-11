# Installation sur Ubuntu

Installation du site sur un Ubuntu tout neuf (24.04 ou 26.04), **avec une base vide** créée au premier démarrage et
**notre propre compte administrateur**.

Version courte du guide complet [installation-serveur.md](installation-serveur.md), qui détaille chaque étape,
la reprise d'une base existante, les sauvegardes et le dépannage. Le code installé est celui de la branche
`serveur-prod`.

Toutes les commandes se tapent **dans Ubuntu, connecté en `root`**, sauf mention « **sur notre PC** ».

---

## 0. Entrer dans Ubuntu

| | Vrai serveur (VPS) | Répétition sur notre PC (WSL) |
|---|---|---|
| Commande, **sur notre PC** (PowerShell) | `ssh root@ADRESSE_IP_DU_SERVEUR` | `wsl -d Ubuntu-26.04 -u root` |
| Nom de domaine et HTTPS | Vrai domaine + certificat (étape 8) | Tunnel cloudflared (étape 8, encadré WSL) |

Une fois entré, les commandes sont les mêmes dans les deux cas.

---

## 1. Préparer le système

```bash
apt update && apt upgrade -y
timedatectl set-timezone Africa/Tunis
```

Pare-feu : seuls SSH, HTTP et HTTPS sont ouverts.

```bash
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw enable
```

**Seulement si le serveur a moins de 2 Go de mémoire** (sinon la compilation échoue) :

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

---

## 2. Installer les logiciels

```bash
apt install -y curl ca-certificates git nginx sqlite3
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt install -y nodejs
node --version     # doit afficher v24.x
```

---

## 3. Créer l'utilisateur du site et ses dossiers

Le site tourne sous l'utilisateur `gestion`, jamais en `root`.

```bash
useradd --system --create-home --shell /usr/sbin/nologin gestion
install -d -o gestion -g gestion -m 755 /opt/gestion-depenses
install -d -o gestion -g gestion -m 700 /var/lib/gestion-depenses /var/lib/gestion-depenses/Sauvegardes
install -d -o root -g gestion -m 750 /etc/gestion-depenses
```

| Dossier | Contenu |
|---|---|
| `/opt/gestion-depenses` | Le code |
| `/etc/gestion-depenses` | La configuration et les secrets |
| `/var/lib/gestion-depenses` | La base `caisse.db` et les sauvegardes |

---

## 4. Récupérer le code

**4.1 Créer une clé d'accès** pour le serveur, et l'afficher :

```bash
sudo -u gestion ssh-keygen -t ed25519 -N "" -f /home/gestion/.ssh/id_ed25519 -C "serveur gestion-depenses"
cat /home/gestion/.ssh/id_ed25519.pub
```

**4.2 La déclarer sur GitHub** : dépôt `Gestion-de-caisse` → **Settings** → **Deploy keys** → **Add deploy key**.
Titre « Serveur », coller la ligne affichée (elle commence par `ssh-ed25519`). **Ne pas** cocher « Allow write
access » : le serveur peut seulement lire le dépôt.

**4.3 Cloner le dépôt** (répondre `yes` à la question « Are you sure you want to continue connecting ») :

```bash
sudo -u gestion git clone -b serveur-prod git@github.com:faresld99/Gestion-de-caisse.git /opt/gestion-depenses
```

---

## 5. Configurer, et choisir notre compte administrateur

**5.1 Copier le modèle de configuration** :

```bash
install -o gestion -g gestion -m 600 /opt/gestion-depenses/deploy/env.exemple /etc/gestion-depenses/env
```

**5.2 Générer le secret des sessions** :

```bash
sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=$(openssl rand -base64 48 | tr -d '\n')|" /etc/gestion-depenses/env
```

**5.3 Choisir notre identifiant et notre mot de passe** :

```bash
nano /etc/gestion-depenses/env
```

Modifier ces deux lignes :

```
ADMIN_USERNAME=notre-identifiant
ADMIN_PASSWORD=notre-mot-de-passe
```

- Mot de passe : **8 caractères minimum, avec au moins une lettre et un chiffre**.
- Utiliser seulement des lettres, des chiffres, `-` et `_` : les caractères `$`, `` ` ``, `"`, `'`, `#`, `\` et
  l'espace sont mal lus dans ce fichier.

Enregistrer : **Ctrl+O**, **Entrée**, puis quitter : **Ctrl+X**.

La base étant vide, ce compte sera créé **à la première connexion** (étape 9).

---

## 6. Installer les services

Le site, et la sauvegarde de chaque nuit à 2 h :

```bash
cp /opt/gestion-depenses/deploy/gestion-depenses.service \
   /opt/gestion-depenses/deploy/gestion-depenses-sauvegarde.service \
   /opt/gestion-depenses/deploy/gestion-depenses-sauvegarde.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable gestion-depenses
systemctl enable --now gestion-depenses-sauvegarde.timer
```

---

## 7. Compiler et démarrer le site

```bash
bash /opt/gestion-depenses/deploy/mettre-a-jour.sh
```

Le script installe les dépendances, compile (environ une minute), puis démarre le site. Il affiche « pas encore de
base : première installation », et doit se terminer par **« Site en ligne. »**

Au démarrage, le site **crée la base** `/var/lib/gestion-depenses/caisse.db`, vide, avec toutes ses tables.

---

## 8. Ouvrir le site au public (nginx et HTTPS)

**8.1 Configurer nginx**, en remplaçant `depenses.exemple.tn` par notre nom de domaine :

```bash
sed "s/DOMAINE/depenses.exemple.tn/" /opt/gestion-depenses/deploy/nginx.conf > /etc/nginx/sites-available/gestion-depenses
ln -sf /etc/nginx/sites-available/gestion-depenses /etc/nginx/sites-enabled/gestion-depenses
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
```

`nginx -t` doit répondre « test is successful ».

**8.2 Pointer le nom de domaine vers le serveur** : chez le fournisseur du domaine, créer un enregistrement **A**,
nom `depenses` (ou `@` pour le domaine nu), valeur **l'adresse IP du serveur**. Vérifier **sur notre PC** :

```powershell
nslookup depenses.exemple.tn
```

**8.3 Certificat HTTPS**, une fois le domaine actif :

```bash
apt install -y certbot python3-certbot-nginx
certbot --nginx -d depenses.exemple.tn --redirect -m NOTRE_EMAIL --agree-tos --no-eff-email
```

Le certificat se renouvelle tout seul. **Le HTTPS est obligatoire** : sans lui, la connexion au site ne fonctionne pas.

> **Répétition sur WSL** : pas d'adresse publique, donc pas de domaine ni de certbot. À l'étape 8.1, remplacer
> `depenses.exemple.tn` par `localhost`, puis ouvrir un tunnel HTTPS temporaire :
>
> ```bash
> curl -fsSL -o /tmp/cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
> apt install -y /tmp/cloudflared.deb
> cloudflared tunnel --no-autoupdate --url http://localhost:80
> ```
>
> Il affiche une adresse `https://….trycloudflare.com` à ouvrir dans le navigateur. Le tunnel reste ouvert tant que la
> commande tourne (Ctrl+C pour l'arrêter).

---

## 9. Première connexion

Ouvrir `https://depenses.exemple.tn` et se connecter avec l'identifiant et le mot de passe de l'étape 5.3 : le compte
administrateur est créé à ce moment-là.

Ensuite, **retirer le mot de passe du fichier de configuration** (il ne sert plus, le compte existe) :

```bash
sed -i "s|^ADMIN_PASSWORD=.*|ADMIN_PASSWORD=|" /etc/gestion-depenses/env
systemctl restart gestion-depenses
```

**Créer d'autres comptes** (par exemple celui de la cliente), ou réinitialiser un mot de passe oublié :

```bash
cd /opt/gestion-depenses
sudo -u gestion bash -c "set -a && . /etc/gestion-depenses/env && set +a && npm run --silent user -- IDENTIFIANT 'MotDePasse1' USER"
```

`ADMIN` au lieu de `USER` pour un compte administrateur.

---

## 10. Vérifications

| Vérification | Comment | Résultat attendu |
|---|---|---|
| Services actifs | `systemctl is-active gestion-depenses nginx gestion-depenses-sauvegarde.timer` | `active` trois fois |
| Site en HTTPS | Ouvrir `https://depenses.exemple.tn` | Page de connexion, cadenas dans la barre d'adresse |
| Saisie | Ajouter une catégorie, une dépense, l'exporter en Excel | Tout fonctionne |
| Sauvegarde | Page **Sauvegardes** → créer une sauvegarde | Elle apparaît dans la liste |
| Téléphone | Ouvrir le site, menu → « Ajouter à l'écran d'accueil » | Icône avec notre logo, plein écran |
| Redémarrage | `reboot`, attendre une minute, rouvrir le site | Le site revient tout seul |
| Sauvegarde de nuit | `ls -lh /var/lib/gestion-depenses/Sauvegardes` le lendemain | Un fichier `sauvegarde-auto-` du jour |

En cas de problème : `journalctl -u gestion-depenses -n 50`, et la section « Dépannage » du
[guide complet](installation-serveur.md#13-dépannage).
