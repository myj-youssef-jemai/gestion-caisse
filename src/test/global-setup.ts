import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Dossier temporaire des bases de test, supprimé une fois tous les fichiers de test terminés
 * (sous Windows, une base SQLite reste verrouillée tant que le processus qui l'a ouverte tourne).
 */
export default function globalSetup() {
  const dir = mkdtempSync(join(tmpdir(), "caisse-tests-"));
  process.env.CAISSE_TEST_DIR = dir;
  return () => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
