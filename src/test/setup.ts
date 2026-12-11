import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, vi } from "vitest";

// `cookies()` / `headers()` de Next lisent la requête simulée de src/test/request.ts.
vi.mock("next/headers", async () => {
  const { request } = await import("./request-store");
  return {
    headers: async () => request.headers,
    cookies: async () => ({
      get: (name: string) => (request.cookies.has(name) ? { name, value: request.cookies.get(name) } : undefined),
      set: (name: string, value: string) => void request.cookies.set(name, value),
      delete: (name: string) => void request.cookies.delete(name),
    }),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

// Base temporaire propre à ce fichier de test, définie avant le premier import de "@/db".
const file = join(process.env.CAISSE_TEST_DIR ?? tmpdir(), `${randomUUID()}.db`);
process.env.DATABASE_URL = `file:${file.replace(/\\/g, "/")}`;
process.env.SESSION_SECRET = "secret-de-test-suffisamment-long-0123456789";
process.env.BCRYPT_COST = "4"; // hachage rapide : le coût de production (12) n'apporte rien aux tests

const { db } = await import("@/db");
const { migrate } = await import("drizzle-orm/libsql/migrator");
await migrate(db, { migrationsFolder: "drizzle" });

afterAll(() => db.$client.close());
