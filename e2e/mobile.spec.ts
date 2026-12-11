import { expect, login, open, test, toast } from "./fixtures";

test("mobile : liste, navigation du bas, ajout d'un revenu", async ({ page }) => {
  await login(page);
  await open(page, "/transactions?from=&to=");
  await expect(page.locator("ul li", { hasText: "Pharmacie" })).toBeVisible();

  await page.getByRole("link", { name: "Revenus" }).click();
  await expect(page.getByRole("heading", { name: "Revenus" })).toBeVisible();
  await page.getByRole("button", { name: "Nouveau revenu" }).click();
  await page.getByRole("dialog").getByPlaceholder("0,000").fill("75");
  await page.getByRole("dialog").getByRole("button", { name: "Ajouter" }).click();
  await toast(page, "Revenu enregistré.");
  await expect(page.locator("ul li", { hasText: "75,000 TND" })).toBeVisible();
});
