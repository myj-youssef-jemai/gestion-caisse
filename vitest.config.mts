import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path("./src"),
      // Marqueur Next.js « serveur uniquement » : sans objet dans les tests.
      "server-only": path("./node_modules/server-only/empty.js"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    // Chaque fichier de test reçoit sa propre base SQLite temporaire, migrée (jamais data/caisse.db).
    globalSetup: ["./src/test/global-setup.ts"],
    setupFiles: ["./src/test/setup.ts"],
    // `npm run test:coverage` : part du code exécutée par les tests unitaires.
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "html"],
      // Code métier et serveur, qui doit être couvert par des tests unitaires. Les écrans sont vérifiés
      // par les tests de bout en bout (e2e/).
      include: [
        "src/lib/**",
        "src/db/**",
        "src/proxy.ts",
        "src/app/**/actions.ts",
        "src/app/api/**",
        "scripts/backup.mjs",
      ],
      exclude: ["**/*.test.ts", "src/lib/use-url-update.ts"],
      // Plancher, juste sous le niveau du 03/12/2026 : une baisse fait échouer la vérification.
      // À remonter quand la couverture progresse, jamais à baisser pour faire passer un changement.
      thresholds: { statements: 80, branches: 73, functions: 82, lines: 83 },
    },
  },
});
