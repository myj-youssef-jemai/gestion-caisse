import { expect, login, open, test, toast } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await login(page);
  await open(page, "/categories");
});

test("création, nom en double refusé", async ({ page }) => {
  const create = async (name: string) => {
    await page.getByRole("button", { name: "Nouvelle catégorie" }).click();
    await page.getByRole("dialog").getByLabel("Nom").fill(name);
    await page.getByRole("dialog").getByRole("button", { name: "Créer" }).click();
  };
  await create("Boulangerie");
  await toast(page, "Catégorie créée.");
  await expect(page.locator("table")).toContainText("Boulangerie");

  await create("boulangerie");
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Une catégorie porte déjà ce nom.");
});

test("désactivation par l'interrupteur, filtre Actives / Inactives", async ({ page }) => {
  const row = page.locator("table tbody tr", { hasText: "Pharmacie" });
  await row.getByRole("switch").click();
  await toast(page, "Catégorie désactivée.");
  await page.getByRole("button", { name: /^Inactives/ }).click();
  await expect(page.locator("table tbody tr")).toHaveCount(2);
});

test("une catégorie utilisée ne se supprime pas : on propose de la désactiver", async ({ page }) => {
  const row = page.locator("table tbody tr", { hasText: "Courses" });
  await row.hover();
  await row.getByRole("button", { name: "Supprimer" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("elle ne peut pas être supprimée");
  await dialog.getByRole("button", { name: "Désactiver" }).click();
  await toast(page, "Catégorie désactivée.");

  const unused = page.locator("table tbody tr", { hasText: "Ancienne" });
  await unused.hover();
  await unused.getByRole("button", { name: "Supprimer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
  await toast(page, "Catégorie supprimée.");
  await expect(page.locator("table")).not.toContainText("Ancienne");
});

test("déjà supprimée depuis un autre appareil : message clair, fenêtre fermée, liste à jour", async ({ page }) => {
  const other = await page.context().newPage();
  await open(other, "/categories");

  const ask = async (p: typeof page) => {
    const row = p.locator("table tbody tr", { hasText: "Ancienne" });
    await row.hover();
    await row.getByRole("button", { name: "Supprimer" }).click();
  };
  await ask(page);
  await ask(other);
  await other.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
  await toast(other, "Catégorie supprimée.");

  await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
  await toast(page, "Catégorie introuvable : elle a déjà été supprimée.");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator("table")).not.toContainText("Ancienne");
});
