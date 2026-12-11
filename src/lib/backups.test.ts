import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { categories, revenues, transactions, users } from "@/db/schema";
import { addCategory, resetDb } from "@/test/db";
import {
  BackupRejected,
  backupPath,
  backupsEnabled,
  createBackup,
  DATA_TABLES,
  deleteBackup,
  listBackups,
  NOT_RESTORED,
  restoreBackup,
  saveImported,
} from "./backups";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sauvegardes-test-"));

beforeAll(() => {
  process.env.BACKUP_DIR = dir;
});

afterAll(() => {
  delete process.env.BACKUP_DIR;
  fs.rmSync(dir, { recursive: true, force: true });
});

beforeEach(async () => {
  await resetDb();
  for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f));
});

describe("sauvegardes", () => {
  it("existent dès qu'un dossier de sauvegarde est défini (BACKUP_DIR)", () => {
    expect(backupsEnabled()).toBe(true);
    delete process.env.BACKUP_DIR;
    expect(backupsEnabled()).toBe(false);
    process.env.BACKUP_DIR = dir;
  });

  it("crée une copie lisible de la base et la liste, classée par type", async () => {
    await addCategory("Courses");
    const name = await createBackup();
    expect(name).toMatch(/^manuelle-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.db$/);
    fs.writeFileSync(path.join(dir, "sauvegarde-auto-2026-11-30.db"), "");
    fs.writeFileSync(path.join(dir, "avant-mise-a-jour-2026-12-01-213344.db"), ""); // serveur : mettre-a-jour.sh
    fs.writeFileSync(path.join(dir, "notes.txt"), "ignoré");

    const list = listBackups();
    expect(list.map((b) => b.kind).sort()).toEqual(["auto", "avant-mise-a-jour", "manuelle"]);
    await db.$client.execute({ sql: "ATTACH DATABASE ? AS copie", args: [path.join(dir, name)] });
    expect((await db.$client.execute("SELECT name FROM copie.categories")).rows[0].name).toBe("Courses");
    await db.$client.execute("DETACH DATABASE copie");
  });

  it("deux sauvegardes dans la même seconde ne s'écrasent pas", async () => {
    const [a, b] = [await createBackup(), await createBackup()];
    expect(a).not.toBe(b);
    expect(listBackups()).toHaveLength(2);
  });

  it("refuse à l'import un fichier qui n'est pas une sauvegarde de l'application", async () => {
    await expect(saveImported(new TextEncoder().encode("du texte"))).rejects.toThrow(BackupRejected);
    // Une base SQLite quelconque est refusée aussi.
    const other = path.join(os.tmpdir(), `autre-${process.pid}.db`);
    await db.$client.execute({ sql: "ATTACH DATABASE ? AS autre", args: [other] });
    await db.$client.execute("CREATE TABLE autre.notes (x TEXT)");
    await db.$client.execute("DETACH DATABASE autre");
    await expect(saveImported(fs.readFileSync(other))).rejects.toThrow("n'est pas une sauvegarde");
    fs.rmSync(other, { force: true });
    expect(listBackups()).toEqual([]);
  });

  it("garde le fichier importé, sauvegarde les données actuelles, puis restaure l'import", async () => {
    await addCategory("Courses");
    const source = await createBackup();
    const imported = await saveImported(fs.readFileSync(path.join(dir, source)));
    expect(imported).toMatch(/^importee-/);
    await db.delete(categories);
    await restoreBackup(imported);
    expect(
      listBackups()
        .map((b) => b.kind)
        .sort(),
    ).toEqual(["avant-restauration", "importee", "manuelle"]);
    expect((await db.select({ name: categories.name }).from(categories)).map((c) => c.name)).toEqual(["Courses"]);
  });

  it("n'accepte que des fichiers du dossier des sauvegardes", async () => {
    await createBackup();
    for (const name of ["../caisse.db", "..\\caisse.db", "C:\\Windows\\x.db", "notes.txt", "absent.db"]) {
      expect(backupPath(name)).toBeNull();
    }
    await expect(restoreBackup("../caisse.db")).rejects.toThrow("Sauvegarde introuvable.");
    expect(() => deleteBackup("../caisse.db")).toThrow(BackupRejected);
  });

  it("supprime une sauvegarde", async () => {
    const name = await createBackup();
    deleteBackup(name);
    expect(listBackups()).toEqual([]);
  });
});

describe("restauration (dans la base, sans arrêter le site)", () => {
  const names = async () => (await db.select({ name: categories.name }).from(categories)).map((c) => c.name).sort();
  /** Modifie une sauvegarde (simule une sauvegarde d'une autre version, ou abîmée). */
  async function alter(name: string, sql: string) {
    await db.$client.execute({ sql: "ATTACH DATABASE ? AS b", args: [path.join(dir, name)] });
    await db.$client.execute(sql);
    await db.$client.execute("DETACH DATABASE b");
  }

  it("remplace les données par celles de la sauvegarde, après avoir sauvegardé les actuelles", async () => {
    const courses = await addCategory("Courses");
    await db.insert(transactions).values({ categoryId: courses.id, date: "2026-11-30", amountMillis: 12500 });
    const name = await createBackup();

    await db.delete(transactions);
    await db.delete(categories);
    await addCategory("Pharmacie");
    await restoreBackup(name);

    expect(await names()).toEqual(["Courses"]);
    expect(await db.select({ a: transactions.amountMillis }).from(transactions)).toEqual([{ a: 12500 }]);
    const before = listBackups().find((b) => b.kind === "avant-restauration")!;
    await db.$client.execute({ sql: "ATTACH DATABASE ? AS avant", args: [path.join(dir, before.name)] });
    expect((await db.$client.execute("SELECT name FROM avant.categories")).rows.map((r) => r.name)).toEqual([
      "Pharmacie",
    ]);
    await db.$client.execute("DETACH DATABASE avant");
  });

  it("refuse ensuite toutes les sessions en cours : reconnexion obligatoire", async () => {
    await db.insert(users).values({ id: 1, username: "cliente", passwordHash: "x", sessionVersion: 2 });
    const name = await createBackup();
    // Depuis la sauvegarde, plusieurs changements de mot de passe : les cookies actuels portent la version 7.
    await db.update(users).set({ sessionVersion: 7 }).where(eq(users.id, 1));
    await restoreBackup(name);
    const [u] = await db.select({ v: users.sessionVersion }).from(users);
    expect(u.v).toBeGreaterThan(7);
  });

  it("restaure une sauvegarde d'une version antérieure (colonne ajoutée depuis)", async () => {
    await db.insert(revenues).values({ date: "2026-11-30", amountMillis: 50000, note: "Loyer" });
    const name = await createBackup();
    await alter(name, "ALTER TABLE b.revenues DROP COLUMN note");
    await db.delete(revenues);
    await restoreBackup(name);
    expect(await db.select({ a: revenues.amountMillis, note: revenues.note }).from(revenues)).toEqual([
      { a: 50000, note: null },
    ]);
  });

  it("tout ou rien : si la copie échoue en route, les données actuelles restent intactes", async () => {
    await addCategory("Courses");
    const name = await createBackup();
    await alter(name, "ALTER TABLE b.categories DROP COLUMN color"); // colonne obligatoire absente
    await db.delete(categories);
    await addCategory("Pharmacie");
    await expect(restoreBackup(name)).rejects.toThrow();
    expect(await names()).toEqual(["Pharmacie"]);
    // La base reste utilisable normalement.
    await addCategory("Boulangerie");
    expect(await names()).toEqual(["Boulangerie", "Pharmacie"]);
  });
});

describe("tables restaurées", () => {
  it("couvrent toutes les tables de la base : une nouvelle table ne peut pas être oubliée", async () => {
    const { rows } = await db.$client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'",
    );
    expect(rows.map((r) => String(r.name)).sort()).toEqual([...DATA_TABLES, ...NOT_RESTORED].sort());
  });

  it("sont rangées dans l'ordre des clés étrangères (une table vient après celles qu'elle référence)", async () => {
    for (const [i, table] of DATA_TABLES.entries()) {
      const { rows } = await db.$client.execute(`PRAGMA foreign_key_list(${table})`);
      for (const ref of rows.map((r) => String(r.table))) {
        expect(DATA_TABLES.indexOf(ref as (typeof DATA_TABLES)[number]), `${table} → ${ref}`).toBeLessThan(i);
      }
    }
  });
});
