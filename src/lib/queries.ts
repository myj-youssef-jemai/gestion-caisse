import "server-only";
import { and, asc, count, desc, eq, gte, lte, sql, type SQL } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { categories, revenues, transactions } from "@/db/schema";
import { isValidISODate, today } from "./dates";
import { parsePageSize } from "./paging";

type SP = Record<string, string | string[] | undefined> | URLSearchParams;
const getter = (sp: SP) => (k: string) => {
  const v = sp instanceof URLSearchParams ? sp.get(k) : sp[k];
  return (Array.isArray(v) ? v[0] : v) ?? undefined;
};
/**
 * Sans période dans l'adresse (ni `from` ni `to`), les listes s'ouvrent sur la journée en cours.
 * Une période vide explicite (`?from=&to=`) affiche tout l'historique.
 */
export function withTodayDefault<F extends { from?: string; to?: string }>(sp: SP, f: F): F {
  const has = (k: string) => (sp instanceof URLSearchParams ? sp.has(k) : k in sp);
  if (has("from") || has("to")) return f;
  const t = today();
  return { ...f, from: t, to: t };
}

const parsePage = (v?: string) => {
  const n = Number(v ?? 1);
  return Number.isInteger(n) && n > 0 ? n : 1;
};

/* ------------------------------------------------------------------ */
/* Solde global                                                         */
/* ------------------------------------------------------------------ */

/** Mémorisé pour la durée d'un rendu : le layout et la page Statistiques le demandent tous les deux. */
export const getBalance = cache(async function getBalance() {
  const [[r], [t]] = await Promise.all([
    db.select({ s: sql<number>`coalesce(sum(${revenues.amountMillis}), 0)` }).from(revenues),
    db
      .select({
        s: sql<number>`coalesce(sum(${transactions.amountMillis}), 0)`,
      })
      .from(transactions),
  ]);
  const revenue = Number(r.s);
  const expense = Number(t.s);
  return { revenue, expense, balance: revenue - expense };
});

/* ------------------------------------------------------------------ */
/* Catégories                                                           */
/* ------------------------------------------------------------------ */

export async function listCategories() {
  return db.select().from(categories).orderBy(desc(categories.isActive), asc(categories.name));
}

/** Nombre de transactions (pour savoir si une catégorie peut être supprimée) et total (export Excel). */
export async function listCategoriesWithStats() {
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      color: categories.color,
      isActive: categories.isActive,
      createdAt: categories.createdAt,
      txCount: sql<number>`count(${transactions.id})`,
      total: sql<number>`coalesce(sum(${transactions.amountMillis}), 0)`,
    })
    .from(categories)
    .leftJoin(transactions, eq(transactions.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(desc(categories.isActive), asc(categories.name));
  return rows.map((r) => ({ ...r, txCount: Number(r.txCount), total: Number(r.total) }));
}

export type CategoryWithStats = Awaited<ReturnType<typeof listCategoriesWithStats>>[number];

/* ------------------------------------------------------------------ */
/* Transactions (dépenses)                                              */
/* ------------------------------------------------------------------ */

export type TxFilters = {
  from?: string;
  to?: string;
  category?: number;
  page: number;
  size: number;
};

type TxCriteria = Omit<TxFilters, "page" | "size">;

export function parseTxFilters(sp: SP): TxFilters {
  const get = getter(sp);
  const from = get("from");
  const to = get("to");
  const category = Number(get("category"));
  return {
    from: isValidISODate(from) ? from : undefined,
    to: isValidISODate(to) ? to : undefined,
    category: Number.isInteger(category) && category > 0 ? category : undefined,
    page: parsePage(get("page")),
    size: parsePageSize(get("size")),
  };
}

function txWhere(f: TxCriteria): SQL | undefined {
  const c: SQL[] = [];
  if (f.from) c.push(gte(transactions.date, f.from));
  if (f.to) c.push(lte(transactions.date, f.to));
  if (f.category) c.push(eq(transactions.categoryId, f.category));
  return c.length ? and(...c) : undefined;
}

const txSelect = {
  id: transactions.id,
  date: transactions.date,
  amountMillis: transactions.amountMillis,
  categoryId: transactions.categoryId,
  categoryName: categories.name,
  categoryColor: categories.color,
  categoryActive: categories.isActive,
};

export type TxRow = Awaited<ReturnType<typeof listAllTransactions>>[number];

export async function listTransactions(f: TxFilters) {
  const where = txWhere(f);
  const [rows, [agg]] = await Promise.all([
    db
      .select(txSelect)
      .from(transactions)
      .innerJoin(categories, eq(transactions.categoryId, categories.id))
      .where(where)
      .orderBy(desc(transactions.date), desc(transactions.id))
      .limit(f.size)
      .offset((f.page - 1) * f.size),
    db
      .select({
        n: count(),
        total: sql<number>`coalesce(sum(${transactions.amountMillis}), 0)`,
      })
      .from(transactions)
      .where(where),
  ]);
  const total = { count: Number(agg.n), amount: Number(agg.total) };
  const pageCount = Math.max(1, Math.ceil(total.count / f.size));
  // Page au-delà de la dernière (ex. dernière ligne supprimée) : on affiche la dernière page.
  if (!rows.length && total.count > 0 && f.page > pageCount) return listTransactions({ ...f, page: pageCount });
  return { rows, total, pageCount };
}

export async function listAllTransactions(f: TxCriteria) {
  return db
    .select(txSelect)
    .from(transactions)
    .innerJoin(categories, eq(transactions.categoryId, categories.id))
    .where(txWhere(f))
    .orderBy(desc(transactions.date), desc(transactions.id));
}

/* ------------------------------------------------------------------ */
/* Revenus                                                              */
/* ------------------------------------------------------------------ */

export type RevenueFilters = { from?: string; to?: string; page: number; size: number };

export function parseRevenueFilters(sp: SP): RevenueFilters {
  const get = getter(sp);
  const from = get("from");
  const to = get("to");
  return {
    from: isValidISODate(from) ? from : undefined,
    to: isValidISODate(to) ? to : undefined,
    page: parsePage(get("page")),
    size: parsePageSize(get("size")),
  };
}

function revWhere(f: Omit<RevenueFilters, "page" | "size">): SQL | undefined {
  const c: SQL[] = [];
  if (f.from) c.push(gte(revenues.date, f.from));
  if (f.to) c.push(lte(revenues.date, f.to));
  return c.length ? and(...c) : undefined;
}

export async function listRevenues(f: RevenueFilters) {
  const where = revWhere(f);
  const [rows, [agg]] = await Promise.all([
    db
      .select()
      .from(revenues)
      .where(where)
      .orderBy(desc(revenues.date), desc(revenues.id))
      .limit(f.size)
      .offset((f.page - 1) * f.size),
    db
      .select({
        n: count(),
        total: sql<number>`coalesce(sum(${revenues.amountMillis}), 0)`,
      })
      .from(revenues)
      .where(where),
  ]);
  const total = { count: Number(agg.n), amount: Number(agg.total) };
  const pageCount = Math.max(1, Math.ceil(total.count / f.size));
  if (!rows.length && total.count > 0 && f.page > pageCount) return listRevenues({ ...f, page: pageCount });
  return { rows, total, pageCount };
}

export async function listAllRevenues(f: Omit<RevenueFilters, "page" | "size">) {
  return db.select().from(revenues).where(revWhere(f)).orderBy(desc(revenues.date), desc(revenues.id));
}

/* ------------------------------------------------------------------ */
/* Statistiques                                                         */
/* ------------------------------------------------------------------ */

export async function getPeriodTotals(from: string, to: string, categoryId?: number) {
  const [[e], [r]] = await Promise.all([
    db
      .select({
        s: sql<number>`coalesce(sum(${transactions.amountMillis}), 0)`,
        n: count(),
      })
      .from(transactions)
      .where(txWhere({ from, to, category: categoryId })),
    db
      .select({
        s: sql<number>`coalesce(sum(${revenues.amountMillis}), 0)`,
        n: count(),
      })
      .from(revenues)
      .where(revWhere({ from, to })),
  ]);
  return {
    expense: Number(e.s),
    expenseCount: Number(e.n),
    revenue: Number(r.s),
    revenueCount: Number(r.n),
  };
}

export async function getEvolution(from: string, to: string, granularity: "day" | "month", categoryId?: number) {
  const txBucket =
    granularity === "day" ? sql<string>`${transactions.date}` : sql<string>`substr(${transactions.date}, 1, 7)`;
  const revBucket = granularity === "day" ? sql<string>`${revenues.date}` : sql<string>`substr(${revenues.date}, 1, 7)`;
  const [exp, rev] = await Promise.all([
    db
      .select({
        bucket: txBucket,
        total: sql<number>`sum(${transactions.amountMillis})`,
      })
      .from(transactions)
      .where(txWhere({ from, to, category: categoryId }))
      .groupBy(txBucket),
    db
      .select({
        bucket: revBucket,
        total: sql<number>`sum(${revenues.amountMillis})`,
      })
      .from(revenues)
      .where(revWhere({ from, to }))
      .groupBy(revBucket),
  ]);
  return {
    expense: new Map(exp.map((r) => [r.bucket, Number(r.total)])),
    revenue: new Map(rev.map((r) => [r.bucket, Number(r.total)])),
  };
}

export async function getExpenseByCategory(from: string, to: string) {
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      color: categories.color,
      total: sql<number>`sum(${transactions.amountMillis})`,
      count: sql<number>`count(*)`,
    })
    .from(transactions)
    .innerJoin(categories, eq(transactions.categoryId, categories.id))
    .where(txWhere({ from, to }))
    .groupBy(categories.id)
    .orderBy(desc(sql`sum(${transactions.amountMillis})`));
  return rows.map((r) => ({
    ...r,
    total: Number(r.total),
    count: Number(r.count),
  }));
}
