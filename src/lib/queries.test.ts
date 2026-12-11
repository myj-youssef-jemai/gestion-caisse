import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { addCategory, resetDb } from "@/test/db";
import { listTransactions, parseTxFilters, withTodayDefault } from "./queries";

describe("withTodayDefault", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 10, 24, 9) }));
  afterEach(() => vi.useRealTimers());

  it("sans période dans l'adresse, la liste s'ouvre sur aujourd'hui", () => {
    const sp = {};
    expect(withTodayDefault(sp, parseTxFilters(sp))).toMatchObject({ from: "2026-11-24", to: "2026-11-24" });
  });

  it("une période vide explicite affiche tout l'historique", () => {
    const sp = { from: "", to: "" };
    expect(withTodayDefault(sp, parseTxFilters(sp))).toMatchObject({ from: undefined, to: undefined });
    const usp = new URLSearchParams("from=&to=");
    expect(withTodayDefault(usp, parseTxFilters(usp))).toMatchObject({ from: undefined, to: undefined });
  });

  it("ignore les dates invalides et les pages incohérentes", () => {
    const sp = { from: "2026-02-30", to: "2026-11-30", page: "-2", size: "999" };
    expect(withTodayDefault(sp, parseTxFilters(sp))).toEqual({
      from: undefined,
      to: "2026-11-30",
      category: undefined,
      page: 1,
      size: 5,
    });
  });
});

describe("listTransactions", () => {
  beforeEach(resetDb);

  it("filtre par période et catégorie, avec total et nombre de pages", async () => {
    const a = await addCategory("A");
    const b = await addCategory("B");
    await db.insert(transactions).values([
      { categoryId: a.id, date: "2026-11-01", amountMillis: 1_000 },
      { categoryId: a.id, date: "2026-11-02", amountMillis: 2_000 },
      { categoryId: a.id, date: "2026-11-03", amountMillis: 3_000 },
      { categoryId: b.id, date: "2026-11-02", amountMillis: 50_000 },
      { categoryId: a.id, date: "2026-10-31", amountMillis: 70_000 },
    ]);
    const res = await listTransactions({ from: "2026-11-01", to: "2026-11-30", category: a.id, page: 1, size: 2 });
    expect(res.total).toEqual({ count: 3, amount: 6_000 });
    expect(res.pageCount).toBe(2);
    expect(res.rows.map((r) => r.date)).toEqual(["2026-11-03", "2026-11-02"]);
  });

  it("une page au-delà de la dernière affiche la dernière", async () => {
    const a = await addCategory("A");
    await db.insert(transactions).values({ categoryId: a.id, date: "2026-11-01", amountMillis: 1_000 });
    const res = await listTransactions({ page: 9, size: 5 });
    expect(res.rows).toHaveLength(1);
  });
});
