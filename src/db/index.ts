import "server-only";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { databaseUrl } from "@/lib/config";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  libsql?: ReturnType<typeof createClient>;
};

const url = databaseUrl();
// Une seule sorte de base : un fichier SQLite. Toute autre adresse est une erreur de configuration.
if (!url.startsWith("file:")) {
  throw new Error(`DATABASE_URL doit désigner un fichier SQLite (file:…), pas « ${url.split(":")[0]}:… ».`);
}

const client =
  globalForDb.libsql ??
  createClient({
    url,
    // Deux écritures simultanées (plusieurs requêtes, sauvegarde) attendent leur tour jusqu'à 5 s
    // au lieu d'échouer aussitôt (« database is locked »).
    timeout: 5000,
  });

if (process.env.NODE_ENV !== "production") globalForDb.libsql = client;

export const db = drizzle(client, { schema });
export { schema };

/** Écriture refusée par une contrainte d'unicité (ex. deux enregistrements simultanés du même nom). */
export function isUniqueViolation(e: unknown): boolean {
  for (let err = e; err instanceof Error; err = err.cause) {
    if (err.message.includes("UNIQUE constraint failed")) return true;
  }
  return false;
}
