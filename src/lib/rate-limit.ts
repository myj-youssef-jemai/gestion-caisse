import "server-only";
import { and, eq, gt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

/**
 * Limitation des tentatives de connexion, stockée en base : elle vaut pour toutes les instances
 * du serveur, et survit à un redémarrage du site.
 */
export const MAX_FAILURES = 8;
export const WINDOW_MS = 15 * 60 * 1000;

export async function isBlocked(key: string, now = Date.now()) {
  const [row] = await db
    .select({ failures: loginAttempts.failures })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.key, key), gt(loginAttempts.resetAt, now)));
  return (row?.failures ?? 0) >= MAX_FAILURES;
}

/** Compte un échec ; la fenêtre de 15 minutes démarre au premier échec. */
export async function recordFailure(key: string, now = Date.now()) {
  // Un seul ordre SQL, donc sans risque de concurrence : les deux CASE lisent la ligne avant modification.
  await db
    .insert(loginAttempts)
    .values({ key, failures: 1, resetAt: now + WINDOW_MS })
    .onConflictDoUpdate({
      target: loginAttempts.key,
      set: {
        failures: sql`CASE WHEN ${loginAttempts.resetAt} <= ${now} THEN 1 ELSE ${loginAttempts.failures} + 1 END`,
        resetAt: sql`CASE WHEN ${loginAttempts.resetAt} <= ${now} THEN ${now + WINDOW_MS} ELSE ${loginAttempts.resetAt} END`,
      },
    });
  // Ménage des fenêtres expirées (la table reste minuscule).
  await db.delete(loginAttempts).where(lte(loginAttempts.resetAt, now));
}

export async function clearFailures(key: string) {
  await db.delete(loginAttempts).where(eq(loginAttempts.key, key));
}
