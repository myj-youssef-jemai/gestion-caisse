#!/usr/bin/env bash
# Met le site en ligne avec la version du code présente dans /opt/gestion-depenses
# (après `git pull`, voir docs/installation-serveur.md). À lancer avec sudo.
# Le site est indisponible environ une minute (compilation) : à faire en dehors des heures d'utilisation.
set -euo pipefail

APP=/opt/gestion-depenses
ENV_FILE=/etc/gestion-depenses/env

DATA=/var/lib/gestion-depenses

echo "1/4 Arrêt du site et copie de la base"
systemctl stop gestion-depenses
# Site arrêté : la base n'est plus modifiée, une simple copie est complète.
if [ -f "$DATA/caisse.db" ]; then
  copy="$DATA/Sauvegardes/avant-mise-a-jour-$(date +%Y-%m-%d-%H%M%S).db"
  sudo -u gestion cp "$DATA/caisse.db" "$copy"
  echo "    $copy"
else
  echo "    (pas encore de base : première installation)"
fi

echo "2/4 Version du code : $(sudo -u gestion git -C "$APP" log -1 --format='%h %s' 2>/dev/null || echo 'copiée sans Git')"

echo "3/4 Installation des dépendances et compilation"
# Variables lues à la compilation (NEXT_PUBLIC_…) : celles du serveur.
sudo -u gestion bash -c "cd '$APP' && set -a && . '$ENV_FILE' && set +a && npm ci --no-audit --no-fund && npm run build"

echo "4/4 Redémarrage (les migrations de la base s'appliquent au démarrage)"
systemctl start gestion-depenses
for _ in $(seq 1 30); do
  if curl -fs -o /dev/null http://127.0.0.1:3000/login; then
    echo "Site en ligne."
    exit 0
  fi
  sleep 1
done
echo "Le site ne répond pas : journalctl -u gestion-depenses -n 50" >&2
exit 1
