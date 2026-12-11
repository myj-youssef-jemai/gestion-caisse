/**
 * Secours en ligne de commande (ex. mot de passe admin perdu) : crée un compte ou réinitialise son mot de passe.
 * La gestion courante des utilisateurs se fait via l'API /api/admin/users.
 *
 * Usage : npm run user -- <identifiant> <mot-de-passe> [ADMIN|USER]
 */
import { config } from "dotenv";
import { createClient } from "@libsql/client";
import bcrypt from "bcryptjs";
import { validatePassword } from "../src/lib/password";

config({ path: ".env.local" });
config();

async function main() {
  const [username, password, roleArg] = process.argv.slice(2);
  const role = (roleArg ?? "USER").toUpperCase();
  if (!username || !password || !["ADMIN", "USER"].includes(role)) {
    console.error("Usage : npm run user -- <identifiant> <mot-de-passe> [ADMIN|USER]");
    process.exit(1);
  }
  const invalid = validatePassword(password);
  if (invalid) {
    console.error(`Mot de passe : ${invalid}`);
    process.exit(1);
  }
  const client = createClient({
    url: process.env.DATABASE_URL ?? "file:./data/caisse.db",
  });
  const hash = await bcrypt.hash(password, 12);
  const existing = await client.execute({
    sql: "SELECT id, username FROM users WHERE lower(username) = lower(?)",
    args: [username],
  });
  // Même compte quelle que soit la casse (« Houda » = « houda ») ; l'identifiant exact est prioritaire.
  const found = existing.rows.find((r) => r.username === username) ?? existing.rows[0];
  if (found) {
    await client.execute({
      sql: "UPDATE users SET password_hash = ?, is_active = 1, session_version = session_version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      args: [hash, found.id],
    });
    console.log(`Mot de passe réinitialisé et compte réactivé pour « ${String(found.username)} ».`);
  } else {
    await client.execute({
      sql: "INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
      args: [username, hash, role],
    });
    console.log(`Compte ${role} « ${username} » créé.`);
  }
  client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
