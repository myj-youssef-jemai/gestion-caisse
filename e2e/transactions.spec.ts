import type { Page } from "@playwright/test";
import { expect, login, open, test, toast } from "./fixtures";

const table = (page: Page) => page.locator("table");
const preset = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await login(page);
  await open(page, "/transactions");
});

test("la liste s'ouvre sur aujourd'hui ; « Tout » affiche l'historique", async ({ page }) => {
  await expect(preset(page, "Aujourd'hui")).toHaveAttribute("aria-pressed", "true");
  await expect(table(page).locator("tbody tr")).toHaveCount(1);
  await expect(table(page)).toContainText("Courses");
  await expect(page.getByText("Total filtré")).toBeVisible();

  await preset(page, "Tout").click();
  await expect(page).toHaveURL(/from=&to=/);
  await expect(table(page).locator("tbody tr")).toHaveCount(2);
  await expect(table(page)).toContainText("Pharmacie");
  await expect(page.getByText("47,500 TND")).toBeVisible();
});

test("filtre par catégorie, repris dans l'export", async ({ page }) => {
  await preset(page, "Tout").click();
  await page.getByRole("combobox").first().click();
  await page.getByRole("option", { name: "Pharmacie" }).click();
  await expect(table(page).locator("tbody tr")).toHaveCount(1);
  await expect(table(page)).toContainText("Pharmacie");
  await expect(page.getByRole("link", { name: "Exporter" })).toHaveAttribute("href", /category=2/);
});

test("ajout : seules les catégories actives sont proposées, le montant est contrôlé", async ({ page }) => {
  await page.getByRole("button", { name: "Nouvelle transaction" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox").click();
  await expect(dialog.getByRole("option")).toHaveText(["Courses", "Pharmacie"]);
  await dialog.getByRole("option", { name: "Pharmacie" }).click();

  const amount = dialog.getByPlaceholder("0,000");
  await amount.fill("8,7555");
  await expect(dialog.getByText("3 chiffres maximum après la virgule.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Ajouter" })).toBeDisabled();
  await amount.fill("8,75");
  await expect(dialog.getByText("8,750 TND")).toBeVisible();
  await dialog.getByRole("button", { name: "Ajouter" }).click();

  await toast(page, "Transaction enregistrée.");
  await expect(table(page).locator("tbody tr")).toHaveCount(2);
  await expect(page.getByText("21,250 TND")).toBeVisible();
});

test("modification puis suppression avec confirmation", async ({ page }) => {
  const row = table(page).locator("tbody tr").first();
  await row.hover();
  await row.getByRole("button", { name: "Modifier" }).click();
  await page.getByRole("dialog").getByPlaceholder("0,000").fill("20");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await toast(page, "Transaction modifiée.");
  await expect(row).toContainText("20,000 TND");

  await row.hover();
  await row.getByRole("button", { name: "Supprimer" }).click();
  const confirm = page.getByRole("dialog", { name: "Supprimer cette transaction ?" });
  await expect(confirm).toContainText("Cette action est définitive.");
  await confirm.getByRole("button", { name: "Supprimer" }).click();
  await toast(page, "Transaction supprimée.");
  await expect(page.getByText("Aucune transaction aujourd'hui")).toBeVisible();
});
