import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: text("created_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
};

/* ------------------------------------------------------------------ */
/* Utilisateurs                                                         */
/* ------------------------------------------------------------------ */

export const ROLES = ["ADMIN", "USER"] as const;
export type Role = (typeof ROLES)[number];

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ROLES }).notNull().default("USER"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  /** Oblige l'utilisateur à changer son mot de passe à la prochaine connexion */
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
  /** Incrémenté à chaque changement de mot de passe / désactivation : invalide les sessions existantes */
  sessionVersion: integer("session_version").notNull().default(0),
  lastLoginAt: text("last_login_at"),
  ...timestamps,
});

/* ------------------------------------------------------------------ */
/* Catégories                                                           */
/* ------------------------------------------------------------------ */

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  /** Couleur hexadécimale #RRGGBB */
  color: text("color").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
});

/* ------------------------------------------------------------------ */
/* Transactions (dépenses) — montants TTC en millièmes (3 décimales)   */
/* ------------------------------------------------------------------ */

export const transactions = sqliteTable(
  "transactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    /** YYYY-MM-DD */
    date: text("date").notNull(),
    /** Montant TTC × 1000 (ex. 12,345 → 12345) */
    amountMillis: integer("amount_millis").notNull(),
    ...timestamps,
  },
  (t) => [index("tx_date_idx").on(t.date), index("tx_category_date_idx").on(t.categoryId, t.date)],
);

/* ------------------------------------------------------------------ */
/* Revenus                                                              */
/* ------------------------------------------------------------------ */

export const revenues = sqliteTable(
  "revenues",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    amountMillis: integer("amount_millis").notNull(),
    note: text("note"),
    ...timestamps,
  },
  (t) => [index("rev_date_idx").on(t.date)],
);

/* ------------------------------------------------------------------ */
/* Tentatives de connexion échouées (limitation par adresse IP)         */
/* ------------------------------------------------------------------ */

export const loginAttempts = sqliteTable("login_attempts", {
  /** Adresse IP du client */
  key: text("key").primaryKey(),
  failures: integer("failures").notNull(),
  /** Fin de la fenêtre de comptage (ms depuis l'epoch) */
  resetAt: integer("reset_at").notNull(),
});

export type User = typeof users.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Revenue = typeof revenues.$inferSelect;
