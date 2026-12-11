import "server-only";

/**
 * Réglages lus dans l'environnement (/etc/gestion-depenses/env sur le serveur, .env.local en développement).
 * Rassemblés ici pour que tous les fichiers les interprètent de la même façon.
 * Lus à chaque appel, pas une fois au chargement : les tests les modifient en cours de route.
 */

/** Base utilisée sans DATABASE_URL : le fichier local du développement. */
export const DEFAULT_DATABASE_URL = "file:./data/caisse.db";

/** Base de données : toujours un fichier SQLite (`file:…`). */
export const databaseUrl = () => process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;

/** Dossier des sauvegardes (serveur : /var/lib/gestion-depenses/Sauvegardes ; développement : ./data/Sauvegardes). */
export const backupDir = () => process.env.BACKUP_DIR;
