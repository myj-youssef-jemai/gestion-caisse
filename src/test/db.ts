import { db } from "@/db";
import { categories, loginAttempts, revenues, transactions, users } from "@/db/schema";

/** Vide toutes les tables (dans l'ordre des clés étrangères). */
export async function resetDb() {
  for (const table of [transactions, revenues, categories, users, loginAttempts]) await db.delete(table);
}

export async function addCategory(name: string, isActive = true, color = "#2a78d6") {
  const [c] = await db.insert(categories).values({ name, color, isActive }).returning();
  return c;
}
