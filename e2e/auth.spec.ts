import { expect, login, open, PASSWORD, sql, test, USER } from "./fixtures";

test.describe("connexion", () => {
  test("une page protégée renvoie vers la connexion, puis y ramène avec le message de bienvenue", async ({ page }) => {
    await page.goto("/transactions");
    await expect(page).toHaveURL(/\/login\?next=%2Ftransactions$/);

    await page.getByLabel("Identifiant").fill(USER);
    await page.getByLabel("Mot de passe").fill("mauvais");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.locator("form [role=alert]")).toHaveText("Identifiant ou mot de passe incorrect.");
    await expect(page.getByLabel("Identifiant")).toHaveValue(USER);
    await expect(page.getByLabel("Mot de passe")).toHaveValue("");

    await page.getByLabel("Mot de passe").fill(PASSWORD);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByText(`Bienvenue, ${USER}`)).toBeVisible();
    await expect(page).toHaveURL(/\/transactions$/);
    await expect(page.getByRole("heading", { name: "Transactions" })).toBeVisible();
  });

  test("déconnexion", async ({ page }) => {
    await login(page);
    await open(page, "/");
    await page.getByRole("button", { name: "Se déconnecter" }).first().click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/revenues");
    await expect(page).toHaveURL(/\/login/);
  });

  test("une session révoquée est refusée dès la page suivante, même sans rechargement", async ({ page }) => {
    await login(page);
    await open(page, "/transactions");
    await sql.execute({
      sql: "UPDATE users SET session_version = session_version + 1 WHERE username = ?",
      args: [USER],
    });
    await page.getByRole("link", { name: "Catégories" }).first().click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("changement de mot de passe exigé : redirection vers /password, puis accès normal", async ({ page }) => {
    await sql.execute({ sql: "UPDATE users SET must_change_password = 1 WHERE username = ?", args: [USER] });
    await login(page);
    await page.goto("/");
    await expect(page).toHaveURL(/\/password$/);
    await page.locator("input[name=current]").fill(PASSWORD);
    await page.locator("input[name=next]").fill("Nouveau2026");
    await page.locator("input[name=confirm]").fill("Nouveau2026");
    await page.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Statistiques" })).toBeVisible();
  });
});
