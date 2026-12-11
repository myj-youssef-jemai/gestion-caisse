// Données des tests de bout en bout : un compte, trois catégories, quelques mouvements datés par rapport à aujourd'hui.
import bcrypt from "bcryptjs";

export const DB_FILE = "e2e/.data/e2e.db";
export const USER = "e2e";
export const PASSWORD = "E2eMotDePasse1";

// Même fuseau que l'application (« aujourd'hui » à Tunis), pour ne pas dépendre de l'heure du serveur de CI.
const dayInTunis = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis" });
const iso = (daysAgo) => {
  const [y, m, d] = dayInTunis.format(new Date()).split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d - daysAgo));
  return date.toISOString().slice(0, 10);
};

let hash;

/** Remet la base dans son état initial (les ID repartent de 1). */
export async function seed(client) {
  hash ??= await bcrypt.hash(PASSWORD, 10);
  await client.batch(
    [
      "DELETE FROM transactions",
      "DELETE FROM revenues",
      "DELETE FROM categories",
      "DELETE FROM users",
      "DELETE FROM login_attempts",
      "DELETE FROM sqlite_sequence",
      { sql: "INSERT INTO users (username, password_hash) VALUES (?, ?)", args: [USER, hash] },
      "INSERT INTO categories (name, color, is_active) VALUES ('Courses', '#16a34a', 1), ('Pharmacie', '#dc2626', 1), ('Ancienne', '#64748b', 0)",
      { sql: "INSERT INTO transactions (category_id, date, amount_millis) VALUES (1, ?, 12500)", args: [iso(0)] },
      { sql: "INSERT INTO transactions (category_id, date, amount_millis) VALUES (2, ?, 35000)", args: [iso(3)] },
      { sql: "INSERT INTO revenues (date, amount_millis, note) VALUES (?, 1150000, 'Pension')", args: [iso(5)] },
    ],
    "write",
  );
}
