/**
 * Données de démonstration : catégories, ~6 mois de transactions (dépenses) et de revenus.
 * Usage : npm run db:seed   (refuse de s'exécuter si des transactions ou revenus existent déjà)
 */
import { config } from "dotenv";
import { createClient } from "@libsql/client";
import { toISODate } from "../src/lib/dates";

config({ path: ".env.local" });
config();

const client = createClient({
  url: process.env.DATABASE_URL ?? "file:./data/caisse.db",
});

// [nom, couleur, active, montant moyen TTC, occurrences / semaine]
const CATEGORIES: [string, string, boolean, number, number][] = [
  ["Matières premières", "#eb6834", true, 145, 3],
  ["Emballages", "#eda100", true, 38, 1.2],
  ["Transport", "#6250d6", true, 55, 1.5],
  ["Énergie", "#e34948", true, 260, 0.25],
  ["Salaires", "#2a78d6", true, 1450, 0.47],
  ["Loyer", "#1baf7a", true, 950, 0.23],
  ["Ancien fournisseur", "#8a8983", false, 0, 0],
];

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const millis = (n: number) => Math.round(n * 1000);

async function main() {
  const [tx, rev] = await Promise.all([
    client.execute("SELECT count(*) AS n FROM transactions"),
    client.execute("SELECT count(*) AS n FROM revenues"),
  ]);
  if (Number(tx.rows[0].n) + Number(rev.rows[0].n) > 0) {
    console.log("Des données existent déjà : seed annulé.");
    return;
  }

  const ids = new Map<string, number>();
  for (const [name, color, active] of CATEGORIES) {
    const found = await client.execute({
      sql: "SELECT id FROM categories WHERE lower(name) = lower(?)",
      args: [name],
    });
    const id =
      found.rows[0]?.id ??
      (
        await client.execute({
          sql: "INSERT INTO categories (name, color, is_active) VALUES (?, ?, ?) RETURNING id",
          args: [name, color, active ? 1 : 0],
        })
      ).rows[0].id;
    ids.set(name, Number(id));
  }

  const stmts: { sql: string; args: (string | number | null)[] }[] = [];
  const end = new Date();
  const start = new Date(end.getFullYear(), end.getMonth() - 5, 1);
  const notes = ["Ventes comptoir", "Commande client", "Ventes marché", null, null];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    for (const [name, , active, avg, perWeek] of CATEGORIES) {
      if (!active || Math.random() > perWeek / 7) continue;
      stmts.push({
        sql: "INSERT INTO transactions (category_id, date, amount_millis) VALUES (?, ?, ?)",
        args: [ids.get(name)!, toISODate(d), millis(avg * rand(0.7, 1.3))],
      });
    }
    if (d.getDay() !== 0) {
      const seasonal = 1 + 0.18 * Math.sin((d.getMonth() / 12) * Math.PI * 2);
      stmts.push({
        sql: "INSERT INTO revenues (date, amount_millis, note) VALUES (?, ?, ?)",
        args: [toISODate(d), millis(rand(380, 620) * seasonal), notes[Math.floor(Math.random() * notes.length)]],
      });
    }
  }
  await client.batch(stmts, "write");
  console.log(`${stmts.length} lignes de démonstration créées (transactions + revenus).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => client.close());
