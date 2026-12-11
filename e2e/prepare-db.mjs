// Crée la base des tests de bout en bout (schéma par les migrations, puis données de départ).
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { DB_FILE, seed } from "./seed.mjs";

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
for (const f of [DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`]) fs.rmSync(f, { force: true });
fs.rmSync(path.join(path.dirname(DB_FILE), "Sauvegardes"), { recursive: true, force: true });

const client = createClient({ url: `file:${DB_FILE}` });
await migrate(drizzle(client), { migrationsFolder: "drizzle" });
await seed(client);
client.close();
