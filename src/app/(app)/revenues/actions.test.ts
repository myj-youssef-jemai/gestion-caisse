import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { revenues } from "@/db/schema";
import { resetDb } from "@/test/db";
import { createUser, signIn } from "@/test/request";
import { commitRevenueImport, deleteRevenue, previewRevenueImport, saveRevenue } from "./actions";

describe("actions Revenus", () => {
  beforeEach(async () => {
    await resetDb();
    await signIn(await createUser("cliente"));
  });

  it("enregistrent, modifient et suppriment un revenu", async () => {
    expect(await saveRevenue({ date: "2026-11-24", amount: "1150", note: "  Pension  " })).toMatchObject({ ok: true });
    const [r] = await db.select().from(revenues);
    expect(r).toMatchObject({ amountMillis: 1_150_000, note: "Pension" });

    expect(await saveRevenue({ id: r.id, date: "2026-11-25", amount: "10", note: "" })).toMatchObject({ ok: true });
    expect((await db.select().from(revenues))[0]).toMatchObject({ date: "2026-11-25", note: null });

    expect(await saveRevenue({ id: 9999, date: "2026-11-25", amount: "10" })).toEqual({
      ok: false,
      error: "Revenu introuvable.",
    });
    expect(await deleteRevenue(r.id)).toMatchObject({ ok: true });
    expect(await db.select().from(revenues)).toEqual([]);
    expect(await deleteRevenue(r.id)).toEqual({ ok: false, error: "Revenu introuvable : il a déjà été supprimé." });
  });

  it("limitent la note à 500 caractères", async () => {
    expect(await saveRevenue({ date: "2026-11-24", amount: "1", note: "x".repeat(501) })).toEqual({
      ok: false,
      error: "Note : 500 caractères maximum.",
    });
  });

  it("importent un fichier, lignes invalides écartées", async () => {
    const csv = `Date;Montant;Note\n01/11/2026;1 150,000;Pension\n02/11/2026;abc;\n03/11/2026;5;${"x".repeat(501)}\n`;
    const fd = new FormData();
    fd.set("file", new File([csv], "revenus.csv"));
    const res = await previewRevenueImport(fd);
    if (!res.ok || !res.data) throw new Error("aperçu refusé");
    expect(res.data.rows).toEqual([{ line: 2, date: "2026-11-01", amountMillis: 1_150_000, note: "Pension" }]);
    expect(res.data.errors).toEqual([
      { line: 3, message: "Montant « abc » invalide." },
      { line: 4, message: "Note trop longue (500 caractères maximum)." },
    ]);
    expect(await commitRevenueImport(res.data.rows)).toMatchObject({ ok: true, data: { count: 1 } });
    expect(await db.select().from(revenues)).toHaveLength(1);
  });
});
