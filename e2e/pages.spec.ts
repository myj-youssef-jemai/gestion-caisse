import { expect, login, open, test } from "./fixtures";

test.beforeEach(async ({ page }) => login(page));

test("statistiques : période et résultat", async ({ page }) => {
  await open(page, "/?period=year");
  await expect(page.getByRole("heading", { name: "Statistiques" })).toBeVisible();
  await expect(page.getByText("1 150,000 TND").first()).toBeVisible();
});

test("guide : les vidéos des chapitres", async ({ page }) => {
  await open(page, "/guide");
  await expect(page.locator("video").first()).toBeVisible();
  expect(await page.locator("video").count()).toBeGreaterThan(10);
});

test("téléchargements Excel", async ({ page }) => {
  for (const url of ["/api/transactions/export", "/api/revenues/template", "/api/categories/export"]) {
    const res = await page.request.get(url);
    expect(res.status(), url).toBe(200);
    expect(res.headers()["content-type"]).toContain("spreadsheetml");
  }
});
