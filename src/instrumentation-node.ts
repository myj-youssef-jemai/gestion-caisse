import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { db } from "@/db";

/**
 * Site en production (`next start` sur notre serveur) : les migrations en attente sont appliquées au démarrage.
 * Rien à lancer à la main lors d'une mise à jour, et la base est créée au premier démarrage.
 * Pas en développement : `npm run db:migrate`.
 */
export async function migrateOnStart() {
  if (process.env.NODE_ENV !== "production") return;
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
}
