import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { afterAll, describe, expect, it } from "vitest";
import { dailyBackup, today, writeDailyBackup } from "./backup.mjs";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "sauvegarde-site-"));
const dbFile = path.join(root, "caisse.db").split(path.sep).join("/");
const databaseUrl = `file:${dbFile}`;
const dir = path.join(root, "Sauvegardes");

afterAll(() => {
  // Windows peut garder un fichier SQLite verrouillé un instant après sa fermeture.
  try {
    fs.rmSync(root, { recursive: true, force: true });
  } catch {}
});

async function rows(file: string) {
  const client = createClient({ url: `file:${file.split(path.sep).join("/")}` });
  try {
    return (await client.execute("SELECT name FROM revenues ORDER BY name")).rows.map((r) => r.name);
  } finally {
    client.close();
  }
}

describe("sauvegarde quotidienne du serveur", () => {
  it("copie la base dans sauvegarde-auto-<jour>.db, une seule fois par jour", async () => {
    const client = createClient({ url: databaseUrl });
    await client.execute("CREATE TABLE revenues (name TEXT)");
    await client.execute("INSERT INTO revenues VALUES ('mars'), ('avril')");
    client.close();

    const first = await dailyBackup({ databaseUrl, dir, day: "2026-12-01" });
    expect(first.created).toBe(true);
    expect(path.basename(first.file)).toBe("sauvegarde-auto-2026-12-01.db");
    expect(await rows(first.file)).toEqual(["avril", "mars"]);

    const again = await dailyBackup({ databaseUrl, dir, day: "2026-12-01" });
    expect(again.created).toBe(false);
    expect(fs.readdirSync(dir)).toEqual(["sauvegarde-auto-2026-12-01.db"]);
  });

  it("ne garde que les plus récentes, sans toucher aux autres fichiers du dossier", async () => {
    for (const day of ["2026-11-28", "2026-11-29", "2026-11-30"]) {
      fs.writeFileSync(path.join(dir, `sauvegarde-auto-${day}.db`), "");
    }
    fs.writeFileSync(path.join(dir, "copie-manuelle.db"), "");

    const { removed } = await dailyBackup({ databaseUrl, dir, day: "2026-12-02", keep: 3 });
    expect(removed.sort()).toEqual(["sauvegarde-auto-2026-11-28.db", "sauvegarde-auto-2026-11-29.db"]);
    expect(fs.readdirSync(dir).sort()).toEqual([
      "copie-manuelle.db",
      "sauvegarde-auto-2026-11-30.db",
      "sauvegarde-auto-2026-12-01.db",
      "sauvegarde-auto-2026-12-02.db",
    ]);
  });

  it("refuse une adresse qui n'est pas un fichier, ou une base introuvable (au lieu de sauvegarder une base vide)", async () => {
    await expect(dailyBackup({ databaseUrl: "caisse.db", dir })).rejects.toThrow("fichier SQLite");
    await expect(dailyBackup({ databaseUrl: `file:${root}/absente.db`, dir })).rejects.toThrow("Base introuvable");
    expect(fs.existsSync(path.join(root, "absente.db"))).toBe(false);
  });

  it("une copie qui échoue ne laisse aucun fichier (ni sauvegarde incomplète, ni fichier provisoire)", async () => {
    const empty = fs.mkdtempSync(path.join(root, "echec-"));
    const copyTo = async (file: string) => {
      fs.writeFileSync(file, "début de copie");
      throw new Error("disque plein");
    };
    await expect(writeDailyBackup({ dir: empty, day: "2026-12-03", copyTo })).rejects.toThrow("disque plein");
    expect(fs.readdirSync(empty)).toEqual([]);
  });

  it("date du jour dans le fuseau de l'activité (Tunis), pas celui du serveur", () => {
    expect(today(new Date("2026-12-01T23:30:00Z"), "Africa/Tunis")).toBe("2026-12-02");
    expect(today(new Date("2026-12-01T22:30:00Z"), "Africa/Tunis")).toBe("2026-12-01");
  });
});
