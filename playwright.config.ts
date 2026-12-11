import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;
// En local : le Chrome installé ; en CI : le Chromium téléchargé par `npx playwright install chromium`.
const channel = process.env.CI ? undefined : "chrome";

/**
 * Tests de bout en bout : l'application compilée (`npm run build` au préalable) tourne sur une base
 * dédiée (e2e/.data), remise à zéro avant chaque test.
 */
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${PORT}`, locale: "fr-FR", trace: "retain-on-failure" },
  projects: [
    { name: "ordinateur", testIgnore: /mobile\.spec/, use: { ...devices["Desktop Chrome"], channel } },
    { name: "mobile", testMatch: /mobile\.spec/, use: { ...devices["Pixel 7"], channel } },
  ],
  webServer: {
    command: `node e2e/prepare-db.mjs && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: "file:./e2e/.data/e2e.db",
      SESSION_SECRET: "secret-des-tests-e2e-sans-valeur-0123456789",
      BACKUP_DIR: "e2e/.data/Sauvegardes",
    },
  },
});
