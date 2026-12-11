import { expect, login, open, test, toast } from "./fixtures";

const csv = (name: string, content: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(content) });

test.beforeEach(async ({ page }) => login(page));

test("revenus : fichier hors modèle → correspondance des colonnes → aperçu → import", async ({ page }) => {
  await open(page, "/revenues?from=&to=");
  await page.getByRole("button", { name: "Importer" }).click();
  const dialog = page.getByRole("dialog", { name: "Importer des revenus" });
  await dialog
    .locator('input[type="file"]')
    .setInputFiles(csv("banque.csv", "Quand;Combien;Commentaire\n02/11/2026;100,250;Vente\n03/11/2026;50;\n"));

  await expect(dialog.getByText("Les colonnes de ce fichier ne suivent pas le modèle.")).toBeVisible();
  await dialog.locator("#map-date").selectOption({ label: "A · Quand" });
  await dialog.locator("#map-amount").selectOption({ label: "B · Combien" });
  await dialog.getByRole("button", { name: "Appliquer" }).click();

  await expect(dialog.getByText("Lignes valides")).toBeVisible();
  await expect(dialog).toContainText("150,250 TND");
  await dialog.getByRole("button", { name: "Importer 2 ligne(s)" }).click();
  await toast(page, "2 revenu(s) importé(s).");
  await expect(page.locator("table tbody tr")).toHaveCount(3);
});

test("transactions : catégorie inconnue créée à l'import, erreurs ligne par ligne", async ({ page }) => {
  await open(page, "/transactions?from=&to=");
  await page.getByRole("button", { name: "Importer" }).click();
  const dialog = page.getByRole("dialog", { name: "Importer des transactions" });
  await dialog
    .locator('input[type="file"]')
    .setInputFiles(
      csv(
        "achats.csv",
        "Date;Catégorie;Montant TTC\n01/11/2026;courses;10\n02/11/2026;Achat MP;5\n31/02/2026;Courses;1\n",
      ),
    );

  await expect(dialog.getByText("Ligne 4 : Date « 31/02/2026 » invalide.")).toBeVisible();
  await expect(dialog.getByText("« Achat MP »")).toBeVisible();
  // Les lignes non associées sont ignorées si l'on importe tout de suite ; ici, on les associe.
  await expect(dialog.getByRole("button", { name: "Importer 1 ligne(s)" })).toBeEnabled();

  await dialog.getByRole("combobox").click();
  await dialog.getByRole("option", { name: "+ Créer la catégorie « Achat MP »" }).click();
  await dialog.getByRole("button", { name: "Appliquer 1 association" }).click();
  await expect(dialog.getByText("nouvelle")).toBeVisible();
  await dialog.getByRole("button", { name: "Importer 2 ligne(s)" }).click();
  await toast(page, "2 transaction(s) importée(s), 1 catégorie(s) créée(s).");
  await expect(page.locator("table")).toContainText("Achat MP");
});
