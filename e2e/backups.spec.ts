import fs from "node:fs";
import { expect, login, open, PASSWORD, sql, test, toast, USER } from "./fixtures";

// Page Sauvegardes (BACKUP_DIR défini par playwright.config.ts).

async function relogin(page: import("@playwright/test").Page) {
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Identifiant").fill(USER);
  await page.getByLabel("Mot de passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText(`Bienvenue, ${USER}`)).toBeVisible();
}

const categoryNames = async () =>
  (await sql.execute("SELECT name FROM categories ORDER BY name")).rows.map((r) => String(r.name));

test.beforeEach(async ({ page }) => {
  fs.rmSync("e2e/.data/Sauvegardes", { recursive: true, force: true });
  await login(page);
  await open(page, "/backups");
});

test("menu, création et téléchargement d'une sauvegarde", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Sauvegardes" })).toBeVisible();
  await expect(page.getByText("sur le serveur", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ouvrir le dossier" })).toHaveCount(0);
  await expect(page.getByRole("navigation").getByRole("link", { name: "Sauvegardes" })).toBeVisible();

  await page.getByRole("button", { name: "Créer une sauvegarde" }).click();
  await toast(page, "Sauvegarde créée.");
  const row = page.locator("table tbody tr", { hasText: "Manuelle" }).first();
  await expect(row).toBeVisible();

  const download = page.waitForEvent("download");
  await row.getByRole("link", { name: "Télécharger" }).click();
  const file = await (await download).path();
  expect(fs.readFileSync(file).subarray(0, 15).toString("latin1")).toBe("SQLite format 3");
});

test("restaurer : les données reviennent à la sauvegarde, puis reconnexion", async ({ page }) => {
  const before = await categoryNames();
  await page.getByRole("button", { name: "Créer une sauvegarde" }).click();
  await toast(page, "Sauvegarde créée.");
  await sql.execute("INSERT INTO categories (name, color) VALUES ('Ajoutée après', '#2a78d6')");

  const row = page.locator("table tbody tr", { hasText: "Manuelle" }).first();
  await row.hover();
  await row.getByRole("button", { name: "Restaurer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Restaurer" }).click();

  await relogin(page);
  expect(await categoryNames()).toEqual(before);
  await open(page, "/backups");
  await expect(page.locator("table tbody tr", { hasText: "Avant restauration" })).toHaveCount(1);
});

test("importer un fichier : il est conservé, les données actuelles sauvegardées, puis restauré", async ({ page }) => {
  await page.getByRole("button", { name: "Créer une sauvegarde" }).click();
  await toast(page, "Sauvegarde créée.");
  const download = page.waitForEvent("download");
  await page.locator("table tbody tr").first().getByRole("link", { name: "Télécharger" }).click();
  const file = await (await download).path();
  await sql.execute("INSERT INTO categories (name, color) VALUES ('Ajoutée après', '#2a78d6')");

  await page.getByLabel("Fichier de sauvegarde à importer").setInputFiles({
    name: "ma-sauvegarde.db",
    mimeType: "application/octet-stream",
    buffer: fs.readFileSync(file),
  });
  await page.getByRole("dialog").getByRole("button", { name: "Importer" }).click();

  await relogin(page);
  expect(await categoryNames()).not.toContain("Ajoutée après");
  await open(page, "/backups");
  for (const kind of ["Importée", "Avant restauration", "Manuelle"]) {
    await expect(page.locator("table tbody tr", { hasText: kind })).toHaveCount(1);
  }
});

test("un fichier qui n'est pas une sauvegarde est refusé, sans rien changer", async ({ page }) => {
  const before = await categoryNames();
  await page.getByLabel("Fichier de sauvegarde à importer").setInputFiles({
    name: "photo.db",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("ceci n'est pas une base"),
  });
  await page.getByRole("dialog").getByRole("button", { name: "Importer" }).click();
  await toast(page, "Ce fichier n'est pas une sauvegarde de Gestion des dépenses.");
  await expect(page).toHaveURL(/\/backups$/);
  expect(await categoryNames()).toEqual(before);
});
