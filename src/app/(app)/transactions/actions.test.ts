import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { categories, transactions } from "@/db/schema";
import { CREATE_CATEGORY } from "@/lib/import";
import { addCategory, resetDb } from "@/test/db";
import { createUser, redirectTo, resetRequest, signIn } from "@/test/request";
import { commitTransactionImport, deleteTransaction, previewTransactionImport, saveTransaction } from "./actions";

const csvForm = (content: string, values?: Record<string, string>) => {
  const fd = new FormData();
  fd.set("file", new File([content], "transactions.csv", { type: "text/csv" }));
  if (values) fd.set("values", JSON.stringify(values));
  return fd;
};

describe("actions Transactions", () => {
  beforeEach(async () => {
    await resetDb();
    await signIn(await createUser("cliente"));
  });

  it("exigent une session valide", async () => {
    resetRequest();
    await expect(saveTransaction({ categoryId: 1, date: "2026-11-24", amount: "10" })).rejects.toEqual(
      redirectTo("/login"),
    );
    await signIn(await createUser("nouvelle", { mustChangePassword: true }));
    await expect(deleteTransaction(1)).rejects.toEqual(redirectTo("/password"));
    await signIn(await createUser("partie", { isActive: false }));
    await expect(deleteTransaction(1)).rejects.toEqual(redirectTo("/login"));
  });

  it("enregistrent une dépense en millièmes", async () => {
    const cat = await addCategory("Courses");
    const res = await saveTransaction({ categoryId: cat.id, date: "2026-11-24", amount: "1 250,75" });
    expect(res).toEqual({ ok: true, message: "Transaction enregistrée." });
    const [tx] = await db.select().from(transactions);
    expect(tx).toMatchObject({ categoryId: cat.id, date: "2026-11-24", amountMillis: 1_250_750 });
  });

  it.each([
    [{ date: "2026-02-30", amount: "10" }, "Date invalide."],
    [{ date: "2026-11-24", amount: "10,1234" }, "3 chiffres maximum après la virgule."],
    [{ date: "2026-11-24", amount: "-4" }, "Le montant doit être supérieur à 0."],
    [{ date: "2026-11-24", amount: "" }, "Le montant est requis."],
  ])("refusent une saisie invalide : %j", async (input, error) => {
    const cat = await addCategory("Courses");
    expect(await saveTransaction({ categoryId: cat.id, ...input })).toEqual({ ok: false, error });
    expect(await db.select().from(transactions)).toEqual([]);
  });

  it("n'acceptent une catégorie inactive que si la transaction l'avait déjà", async () => {
    const active = await addCategory("Courses");
    const old = await addCategory("Ancienne", false);
    const other = await addCategory("Autre ancienne", false);
    expect(await saveTransaction({ categoryId: old.id, date: "2026-11-24", amount: "5" })).toEqual({
      ok: false,
      error: "Cette catégorie est inactive.",
    });
    const [tx] = await db
      .insert(transactions)
      .values({ categoryId: old.id, date: "2026-11-01", amountMillis: 1_000 })
      .returning();
    const edit = (categoryId: number) => saveTransaction({ id: tx.id, categoryId, date: "2026-11-02", amount: "7" });
    expect(await edit(old.id)).toMatchObject({ ok: true, message: "Transaction modifiée." });
    expect(await edit(other.id)).toEqual({ ok: false, error: "Cette catégorie est inactive." });
    expect(await edit(active.id)).toMatchObject({ ok: true });
    expect(await edit(9999)).toEqual({ ok: false, error: "Catégorie introuvable." });
    expect(await saveTransaction({ id: 9999, categoryId: active.id, date: "2026-11-02", amount: "7" })).toEqual({
      ok: false,
      error: "Transaction introuvable.",
    });
  });

  it("suppriment une transaction", async () => {
    const cat = await addCategory("Courses");
    const [tx] = await db
      .insert(transactions)
      .values({ categoryId: cat.id, date: "2026-11-01", amountMillis: 1 })
      .returning();
    expect(await deleteTransaction(tx.id)).toMatchObject({ ok: true });
    expect(await db.select().from(transactions)).toEqual([]);
    // Déjà supprimée (autre appareil) : pas de faux « supprimée ».
    expect(await deleteTransaction(tx.id)).toEqual({
      ok: false,
      error: "Transaction introuvable : elle a déjà été supprimée.",
    });
  });

  it("importent un fichier de bout en bout : aperçu, association, création de catégorie, enregistrement", async () => {
    await addCategory("Courses");
    const file = "Date;Catégorie;Montant TTC\n24/11/2026;courses;12,5\n24/11/2026;Achat MP;3\n31/02/2026;Courses;1\n";

    const first = await previewTransactionImport(csvForm(file));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.data?.rows).toHaveLength(1);
    expect(first.data?.errors).toEqual([{ line: 4, message: "Date « 31/02/2026 » invalide." }]);
    expect(first.data?.values?.unmatched).toMatchObject([{ key: "achat mp", count: 1, reason: "unknown" }]);

    const second = await previewTransactionImport(csvForm(file, { "achat mp": CREATE_CATEGORY }));
    if (!second.ok || !second.data) throw new Error("aperçu refusé");
    expect(second.data.rows).toHaveLength(2);

    const res = await commitTransactionImport(second.data.rows);
    expect(res).toMatchObject({ ok: true, message: "2 transaction(s) importée(s), 1 catégorie(s) créée(s)." });
    const cats = await db.select().from(categories).orderBy(asc(categories.name));
    expect(cats.map((c) => c.name)).toEqual(["Achat MP", "Courses"]);
    const achat = cats[0];
    expect(await db.select().from(transactions).where(eq(transactions.categoryId, achat.id))).toHaveLength(1);
  });

  it("refusent des lignes d'import modifiées dans le navigateur", async () => {
    const cat = await addCategory("Courses");
    const row = {
      line: 2,
      date: "2026-11-24",
      categoryId: cat.id,
      categoryName: cat.name,
      categoryColor: cat.color,
      amountMillis: -5,
    };
    expect(await commitTransactionImport([row])).toEqual({
      ok: false,
      error: "Données d'import invalides. Rechargez le fichier.",
    });
    expect(await commitTransactionImport([])).toMatchObject({ ok: false });
  });
});
