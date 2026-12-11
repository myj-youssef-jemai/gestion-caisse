// Sauvegarde quotidienne de la base (fichier SQLite), lancée chaque nuit sur le serveur
// (deploy/gestion-depenses-sauvegarde.timer) :
//
//   DATABASE_URL=file:… BACKUP_DIR=… node scripts/backup.mjs
//
// Copie cohérente de la base, même pendant l'utilisation (VACUUM INTO), dans BACKUP_DIR :
// sauvegarde-auto-AAAA-MM-JJ.db (une par jour ; relancer le même jour ne refait rien). Les 30 plus récentes
// sont gardées. À copier aussi HORS du serveur : un disque qui meurt emporte les sauvegardes qu'il contient.
//
// En JavaScript, et sans compilation : le serveur le lance directement avec `node`.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";

/** Nombre de sauvegardes automatiques gardées (une par jour). Les autres se gèrent dans la page Sauvegardes. */
export const KEEP = 30;
const DAILY = /^sauvegarde-auto-\d{4}-\d{2}-\d{2}\.db$/;

/** Date du jour (AAAA-MM-JJ) dans le fuseau de l'activité, comme « aujourd'hui » dans l'application. */
export function today(now = new Date(), timeZone = process.env.NEXT_PUBLIC_TIME_ZONE || "Africa/Tunis") {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}`;
}

/** Sauvegarde du jour de la base désignée par `databaseUrl` (file:…). */
export async function dailyBackup({ databaseUrl, dir, day = today(), keep = KEEP }) {
  if (!databaseUrl?.startsWith("file:")) throw new Error("DATABASE_URL doit désigner un fichier SQLite (file:…).");
  // Sans cette vérification, une adresse erronée créerait une base vide… et la sauvegarderait.
  const dbFile = databaseUrl.slice("file:".length);
  if (!fs.existsSync(dbFile)) throw new Error(`Base introuvable : ${path.resolve(dbFile)}`);

  return writeDailyBackup({
    dir,
    day,
    keep,
    copyTo: async (file) => {
      const client = createClient({ url: databaseUrl, timeout: 5000 });
      try {
        await client.execute({ sql: "VACUUM INTO ?", args: [file] });
      } finally {
        client.close();
      }
    },
  });
}

/**
 * Crée `sauvegarde-auto-<day>.db` dans `dir`, si elle n'existe pas encore, puis supprime les sauvegardes
 * automatiques au-delà des `keep` plus récentes. Séparé de dailyBackup pour tester une copie qui échoue.
 *
 * @param {object} options
 * @param {string} options.dir Dossier des sauvegardes (créé au besoin).
 * @param {string} options.day Jour de la sauvegarde, AAAA-MM-JJ.
 * @param {(file: string) => Promise<void>} options.copyTo Écrit une copie cohérente de la base dans `file`
 *   (VACUUM INTO, qui refuse d'écrire sur un fichier existant).
 * @param {number} [options.keep]
 * @returns {Promise<{ file: string; created: boolean; removed: string[] }>}
 */
export async function writeDailyBackup({ dir, day, copyTo, keep = KEEP }) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `sauvegarde-auto-${day}.db`);
  const created = !fs.existsSync(file);
  if (created) {
    // Écrite sous un nom provisoire : une copie interrompue ne passe jamais pour une sauvegarde complète
    // (la page Sauvegardes ne liste que les fichiers .db).
    const partial = `${file}.partiel`;
    fs.rmSync(partial, { force: true });
    try {
      await copyTo(partial);
    } catch (e) {
      fs.rmSync(partial, { force: true });
      throw e;
    }
    fs.renameSync(partial, file);
  }

  // Noms datés AAAA-MM-JJ : l'ordre alphabétique est l'ordre chronologique.
  const removed = fs
    .readdirSync(dir)
    .filter((name) => DAILY.test(name))
    .sort()
    .reverse()
    .slice(keep);
  for (const name of removed) fs.rmSync(path.join(dir, name), { force: true });
  return { file, created, removed };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { DATABASE_URL, BACKUP_DIR } = process.env;
  if (!DATABASE_URL || !BACKUP_DIR) {
    console.error("Usage : DATABASE_URL=file:… BACKUP_DIR=… node scripts/backup.mjs");
    process.exit(1);
  }
  try {
    const { file, created, removed } = await dailyBackup({ databaseUrl: DATABASE_URL, dir: BACKUP_DIR });
    console.log(created ? `Sauvegarde créée : ${file}` : `Sauvegarde du jour déjà faite : ${file}`);
    if (removed.length) console.log(`Anciennes sauvegardes supprimées : ${removed.join(", ")}`);
  } catch (e) {
    console.error(`Échec de la sauvegarde : ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}
