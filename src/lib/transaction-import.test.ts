import { asc } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { categories, transactions } from "@/db/schema";
import { addCategory, resetDb } from "@/test/db";
import { ImportRejected } from "./excel-import";
import { CREATE_CATEGORY, REACTIVATE_CATEGORY } from "./import";
import { resolveTransactionRows, saveImportedTransactions, type TxImportRow } from "./transaction-import";

const CATS = [
  { id: 1, name: "Énergie", color: "#111111", isActive: true },
  { id: 2, name: "Transport", color: "#222222", isActive: true },
  { id: 3, name: "Ancien fournisseur", color: "#333333", isActive: false },
];

const row = (line: number, category: string, amount: unknown = "10", date: unknown = "15/11/2026") => ({
  line,
  cells: { date, category, amount },
});

describe("resolveTransactionRows", () => {
  it("rattache une catégorie active par nom (sans accents ni casse) ou par ID", () => {
    const { rows, errors } = resolveTransactionRows([row(2, "energie"), row(3, "2")], CATS, {}, "dmy");
    expect(errors).toEqual([]);
    expect(rows.map((r) => [r.line, r.categoryId, r.amountMillis, r.date])).toEqual([
      [2, 1, 10_000, "2026-11-15"],
      [3, 2, 10_000, "2026-11-15"],
    ]);
  });

  it("signale les lignes invalides avec leur numéro", () => {
    const { rows, errors } = resolveTransactionRows(
      [row(2, "Énergie", "abc"), row(3, "Énergie", "5", "31/02/2026"), row(4, "")],
      CATS,
      {},
      "dmy",
    );
    expect(rows).toEqual([]);
    expect(errors).toEqual([
      { line: 2, message: "Montant « abc » invalide." },
      { line: 3, message: "Date « 31/02/2026 » invalide." },
      { line: 4, message: "Catégorie manquante." },
    ]);
  });

  it("met en attente les catégories inconnues ou inactives, regroupées, avec les actions possibles", () => {
    const { rows, values } = resolveTransactionRows(
      [row(2, "Achat MP"), row(3, "achat mp"), row(4, "Ancien fournisseur")],
      CATS,
      {},
      "dmy",
    );
    expect(rows).toEqual([]);
    expect(values.unmatched).toMatchObject([
      { key: "achat mp", count: 2, reason: "unknown", actions: [{ value: CREATE_CATEGORY }] },
      { key: "ancien fournisseur", count: 1, reason: "inactive", actions: [{ value: REACTIVATE_CATEGORY }] },
    ]);
    expect(values.options.map((o) => o.label)).toEqual(["Énergie", "Transport"]);
  });

  it("applique les associations choisies : catégorie existante, création, réactivation", () => {
    const { rows, values } = resolveTransactionRows(
      [row(2, "Taxi"), row(3, "Achat MP"), row(4, "Ancien fournisseur")],
      CATS,
      { taxi: "2", "achat mp": CREATE_CATEGORY, "ancien fournisseur": REACTIVATE_CATEGORY },
      "dmy",
    );
    expect(values.unmatched).toEqual([]);
    expect(rows).toMatchObject([
      { line: 2, categoryId: 2, categoryName: "Transport" },
      { line: 3, categoryId: null, categoryName: "Achat MP", newCategory: true },
      { line: 4, categoryId: 3, reactivate: true },
    ]);
  });
});

describe("saveImportedTransactions", () => {
  beforeEach(resetDb);

  const tx = (line: number, r: Partial<TxImportRow>): TxImportRow => ({
    line,
    date: "2026-11-15",
    categoryId: null,
    categoryName: "",
    categoryColor: "#2a78d6",
    amountMillis: 1_000,
    ...r,
  });

  it("crée les catégories demandées (une seule par nom), réactive, puis insère tout", async () => {
    const old = await addCategory("Ancien fournisseur", false);
    const created = await saveImportedTransactions([
      tx(2, { categoryName: "Achat MP", newCategory: true }),
      tx(3, { categoryName: "achat  mp", newCategory: true }),
      tx(4, { categoryId: old.id, categoryName: old.name, reactivate: true }),
    ]);
    expect(created).toBe(1);
    const cats = await db.select().from(categories).orderBy(asc(categories.name));
    expect(cats.map((c) => [c.name, c.isActive])).toEqual([
      ["Achat MP", true],
      ["Ancien fournisseur", true],
    ]);
    expect(await db.select().from(transactions)).toHaveLength(3);
  });

  it("annule tout si une catégorie a été désactivée entre l'aperçu et la confirmation", async () => {
    const ok = await addCategory("Énergie");
    const off = await addCategory("Transport", false);
    await expect(
      saveImportedTransactions([
        tx(2, { categoryName: "Nouvelle", newCategory: true }),
        tx(3, { categoryId: ok.id }),
        tx(4, { categoryId: off.id }),
      ]),
    ).rejects.toThrow(ImportRejected);
    expect(await db.select().from(transactions)).toEqual([]);
    expect((await db.select().from(categories)).map((c) => c.name).sort()).toEqual(["Transport", "Énergie"]);
  });
});
