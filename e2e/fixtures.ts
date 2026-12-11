import { test as base, expect, type Page } from "@playwright/test";
import { createClient } from "@libsql/client";
import { DB_FILE, PASSWORD, seed, USER } from "./seed.mjs";

export { expect, PASSWORD, USER };

/** Accès direct à la base de test (préparer un cas, vérifier un effet). */
export const sql = createClient({ url: `file:${DB_FILE}` });

/** Ouvre une page et attend la fin de l'écran de démarrage (qui recouvre l'interface). */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await page.locator(".splash").waitFor({ state: "detached" });
}

/** Se connecte par l'API (le cookie de session est partagé avec le navigateur). */
export async function login(page: Page) {
  const res = await page.request.post("/api/auth/login", { data: { username: USER, password: PASSWORD } });
  expect(res.ok()).toBe(true);
}

/** Toast de confirmation. */
export const toast = (page: Page, text: string) => expect(page.getByText(text, { exact: true })).toBeVisible();

export const test = base.extend<{ pageErrors: void }>({
  // Chaque test part de la même base et échoue si la page lève une erreur JavaScript.
  pageErrors: [
    async ({ page }, use) => {
      await seed(sql);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await use();
      expect(errors, "erreurs JavaScript dans la page").toEqual([]);
    },
    { auto: true },
  ],
});
