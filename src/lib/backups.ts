import "server-only";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { db } from "@/db";
import { backupDir, databaseUrl } from "./config";
import { toISODate } from "./dates";

/**
 * Sauvegardes : fichiers .db dans le dossier BACKUP_DIR.
 * Serveur : /var/lib/gestion-depenses/Sauvegardes (voir docs/installation-serveur.md) ; développement :
 * ./data/Sauvegardes. Sans BACKUP_DIR, la page Sauvegardes n'est pas proposée.
 */
export const backupsEnabled = () => !!backupDir();
// Dossier connu seulement à l'exécution : exclu du traçage des fichiers à la compilation
// (sinon tout le projet serait considéré comme lu par le serveur, données locales comprises).
const dir = () => /* turbopackIgnore: true */ backupDir()!;
const inDir = (name: string) => path.join(/* turbopackIgnore: true */ dir(), name);

export type BackupKind = "auto" | "manuelle" | "avant-restauration" | "avant-mise-a-jour" | "importee" | "autre";
export type BackupInfo = { name: string; kind: BackupKind; createdAt: string; size: number };

const KINDS: [prefix: string, kind: BackupKind][] = [
  ["sauvegarde-auto-", "auto"],
  ["manuelle-", "manuelle"],
  ["avant-restauration-", "avant-restauration"],
  ["avant-mise-a-jour-", "avant-mise-a-jour"], // serveur : deploy/mettre-a-jour.sh
  ["importee-", "importee"],
];
const kindOf = (name: string): BackupKind => KINDS.find(([p]) => name.startsWith(p))?.[1] ?? "autre";

/** Nom de fichier sûr : un fichier .db du dossier des sauvegardes, jamais un chemin vers ailleurs. */
export function backupPath(name: string): string | null {
  if (path.basename(name) !== name || !name.toLowerCase().endsWith(".db")) return null;
  const file = inDir(name);
  return fs.existsSync(file) ? file : null;
}

/** Date et heure locales du moment, AAAA-MM-JJ-HH-MM-SS (nom de fichier : ni « : » ni espace). */
const stamp = (d = new Date()) => `${toISODate(d)}-${d.toTimeString().slice(0, 8).replaceAll(":", "-")}`;

/** Nom libre dans le dossier (suffixe -2, -3… si deux sauvegardes tombent dans la même seconde). */
function freshName(prefix: string) {
  const base = `${prefix}${stamp()}`;
  for (let i = 1; ; i++) {
    const name = i === 1 ? `${base}.db` : `${base}-${i}.db`;
    if (!fs.existsSync(inDir(name))) return name;
  }
}

export function listBackups(): BackupInfo[] {
  if (!fs.existsSync(dir())) return [];
  return fs
    .readdirSync(dir(), { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(".db"))
    .map((e) => {
      const st = fs.statSync(inDir(e.name));
      return { name: e.name, kind: kindOf(e.name), createdAt: st.mtime.toISOString(), size: st.size };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Copie cohérente de la base actuelle (même pendant l'utilisation). */
export async function createBackup(kind: "manuelle" | "avant-restauration" = "manuelle") {
  fs.mkdirSync(dir(), { recursive: true });
  const name = freshName(`${kind}-`);
  const tmp = inDir(`${name}.tmp`);
  fs.rmSync(tmp, { force: true });
  try {
    await db.$client.execute({ sql: "VACUUM INTO ?", args: [tmp] });
    fs.renameSync(tmp, inDir(name));
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  return name;
}

const SQLITE_HEADER = Buffer.from("SQLite format 3\0", "latin1");

/** Le fichier est-il une base de l'application (et pas n'importe quel fichier .db) ? */
async function isAppDatabase(file: string) {
  const head = Buffer.alloc(16);
  const fd = fs.openSync(file, "r");
  try {
    fs.readSync(fd, head, 0, 16, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (!head.equals(SQLITE_HEADER)) return false;
  // Lu en le rattachant à la base principale puis en le détachant : sous Windows, un client libSQL séparé
  // garderait le fichier verrouillé après sa fermeture (suppression impossible ensuite).
  const alias = `verif_${randomBytes(6).toString("hex")}`;
  try {
    await db.$client.execute({ sql: `ATTACH DATABASE ? AS ${alias}`, args: [file] });
  } catch {
    return false;
  }
  try {
    const { rows } = await db.$client.execute(
      `SELECT name FROM ${alias}.sqlite_master WHERE type = 'table' AND name IN ('users', 'categories', 'transactions', 'revenues')`,
    );
    return rows.length === 4;
  } catch {
    return false;
  } finally {
    await db.$client.execute(`DETACH DATABASE ${alias}`);
  }
}

export class BackupRejected extends Error {}

/** Fichier importé : vérifié, puis conservé dans la liste (« Importée »). Renvoie son nom. */
export async function saveImported(data: Uint8Array) {
  fs.mkdirSync(dir(), { recursive: true });
  const name = freshName("importee-");
  const tmp = inDir(`${name}.tmp`);
  fs.writeFileSync(tmp, data);
  try {
    if (!(await isAppDatabase(tmp))) {
      throw new BackupRejected("Ce fichier n'est pas une sauvegarde de Gestion des dépenses.");
    }
    fs.renameSync(tmp, inDir(name));
    return name;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

/**
 * Restaure une sauvegarde : les données actuelles sont d'abord sauvegardées (« Avant restauration »), puis
 * remplacées dans la base, sans arrêter le site (restoreInPlace).
 */
export async function restoreBackup(name: string) {
  const file = backupPath(name);
  if (!file) throw new BackupRejected("Sauvegarde introuvable.");
  if (!(await isAppDatabase(file))) {
    throw new BackupRejected("Ce fichier n'est pas une sauvegarde de Gestion des dépenses.");
  }
  await createBackup("avant-restauration");
  await restoreInPlace(file);
}

/**
 * Tables des données, dans l'ordre des clés étrangères (catégories avant transactions).
 * Toute nouvelle table doit être ajoutée ici, ou à NOT_RESTORED : un test le vérifie (backups.test.ts).
 */
export const DATA_TABLES = ["users", "categories", "transactions", "revenues"] as const;
/** Tables volontairement non restaurées : login_attempts est vidée (blocages liés aux adresses IP du moment). */
export const NOT_RESTORED = ["login_attempts"] as const;

/**
 * Les données de la sauvegarde remplacent celles de la base, en une seule transaction
 * (tout ou rien), sans arrêter le site. Toutes les sessions sont ensuite refusées : reconnexion obligatoire.
 *
 * Colonnes communes seulement : une sauvegarde d'une version antérieure (colonne ajoutée depuis, avec une valeur
 * par défaut) se restaure ; la structure de la base, elle, reste celle de la version installée.
 */
async function restoreInPlace(file: string) {
  // Connexion dédiée et unique : la sauvegarde y reste rattachée pendant toute l'opération
  // (le client principal répartit ses requêtes sur plusieurs connexions).
  const conn = createClient({
    url: databaseUrl(),
    concurrency: 1,
    timeout: 5000,
  });
  try {
    await conn.execute({ sql: "ATTACH DATABASE ? AS sauvegarde", args: [file] });
    try {
      const copies = [];
      for (const table of DATA_TABLES) {
        const cols = await commonColumns(conn, table);
        copies.push(`INSERT INTO main.${table} (${cols}) SELECT ${cols} FROM sauvegarde.${table}`);
      }
      // batch : une seule transaction, annulée entièrement à la moindre erreur.
      await conn.batch(
        [
          ...[...DATA_TABLES].reverse().map((table) => `DELETE FROM main.${table}`),
          ...copies,
          "DELETE FROM main.login_attempts",
          // Au-dessus de toute version déjà signée dans un cookie : les sessions en cours sont refusées.
          {
            sql: "UPDATE main.users SET session_version = max(session_version, ?) + 1",
            args: [await liveSessionMax(conn)],
          },
        ],
        "write",
      );
    } finally {
      await conn.execute("DETACH DATABASE sauvegarde").catch(() => {});
    }
  } finally {
    conn.close();
  }
}

async function liveSessionMax(conn: ReturnType<typeof createClient>) {
  const [{ v }] = (await conn.execute("SELECT coalesce(max(session_version), 0) AS v FROM main.users")).rows;
  return Number(v);
}

async function commonColumns(conn: ReturnType<typeof createClient>, table: string) {
  const names = async (schema: string) =>
    (await conn.execute(`PRAGMA ${schema}.table_info(${table})`)).rows.map((r) => String(r.name));
  const inBackup = new Set(await names("sauvegarde"));
  return (await names("main"))
    .filter((c) => inBackup.has(c))
    .map((c) => `"${c}"`)
    .join(", ");
}

export function deleteBackup(name: string) {
  const file = backupPath(name);
  if (!file) throw new BackupRejected("Sauvegarde introuvable.");
  fs.rmSync(file);
}
