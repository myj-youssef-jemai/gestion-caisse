import { asc } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { categories, transactions } from "@/db/schema";
import { addCategory, resetDb } from "@/test/db";
import { createUser, signIn } from "@/test/request";
import {
  commitCategoryImport,
  deleteCategory,
  previewCategoryImport,
  saveCategory,
  setCategoryActive,
} from "./actions";

const allNames = async () => (await db.select().from(categories).orderBy(asc(categories.name))).map((c) => c.name);

describe("actions Catégories", () => {
  beforeEach(async () => {
    await resetDb();
    await signIn(await createUser("cliente"));
  });

  it("créent et renomment une catégorie, couleur en minuscules", async () => {
    expect(await saveCategory({ name: "  Courses ", color: "#2A78D6", isActive: true })).toMatchObject({ ok: true });
    const [c] = await db.select().from(categories);
    expect(c).toMatchObject({ name: "Courses", color: "#2a78d6" });
    expect(await saveCategory({ id: c.id, name: "courses", color: "#2a78d6", isActive: true })).toMatchObject({
      ok: true,
      message: "Catégorie modifiée.",
    });
    expect(await allNames()).toEqual(["courses"]);
  });

  it("refusent un nom déjà pris (sans tenir compte de la casse), trop long ou une couleur invalide", async () => {
    await addCategory("Courses");
    expect(await saveCategory({ name: "COURSES", color: "#2a78d6", isActive: true })).toEqual({
      ok: false,
      error: "Une catégorie porte déjà ce nom.",
    });
    expect(await saveCategory({ name: "x".repeat(61), color: "#2a78d6", isActive: true })).toEqual({
      ok: false,
      error: "60 caractères maximum.",
    });
    expect(await saveCategory({ name: "Eau", color: "bleu", isActive: true })).toMatchObject({ ok: false });
    expect(await saveCategory({ id: 9999, name: "Eau", color: "#2a78d6", isActive: true })).toEqual({
      ok: false,
      error: "Catégorie introuvable.",
    });
  });

  it("considèrent comme identiques deux noms qui ne diffèrent que par les accents ou les espaces", async () => {
    const energie = await addCategory("Énergie");
    for (const name of ["Energie", "ENERGIE", " énergie "]) {
      expect(await saveCategory({ name, color: "#2a78d6", isActive: true })).toEqual({
        ok: false,
        error: "Une catégorie porte déjà ce nom.",
      });
    }
    // Corriger l'orthographe de sa propre catégorie reste possible.
    expect(await saveCategory({ id: energie.id, name: "Energie", color: "#2a78d6", isActive: true })).toMatchObject({
      ok: true,
    });
    expect(await saveCategory({ name: "Frais   bancaires", color: "#2a78d6", isActive: true })).toMatchObject({
      ok: true,
    });
    expect(await allNames()).toEqual(["Energie", "Frais bancaires"]);
  });

  it("import : une seule catégorie par nom, même si l'envoi contient des doublons", async () => {
    await addCategory("Énergie");
    const row = (line: number, name: string) => ({ line, name, color: "#2a78d6", isActive: true });
    const res = await commitCategoryImport([
      row(2, "Transport"),
      row(3, "transport"),
      row(4, "Transport"),
      row(5, "energie"),
    ]);
    expect(res).toMatchObject({ ok: true, data: { count: 1 } });
    expect(await allNames()).toEqual(["Transport", "Énergie"]);
  });

  it("activent / désactivent", async () => {
    const c = await addCategory("Courses");
    expect(await setCategoryActive(c.id, false)).toEqual({ ok: true, message: "Catégorie désactivée." });
    expect((await db.select().from(categories))[0].isActive).toBe(false);
    expect(await setCategoryActive(9999, true)).toEqual({ ok: false, error: "Catégorie introuvable." });
  });

  it("ne suppriment pas une catégorie utilisée par des transactions", async () => {
    const used = await addCategory("Courses");
    const unused = await addCategory("Vide");
    await db.insert(transactions).values({ categoryId: used.id, date: "2026-11-01", amountMillis: 1 });
    expect(await deleteCategory(used.id)).toEqual({
      ok: false,
      error: "1 transaction(s) utilisent cette catégorie : désactivez-la plutôt que de la supprimer.",
    });
    expect(await deleteCategory(unused.id)).toMatchObject({ ok: true });
    expect(await deleteCategory(unused.id)).toEqual({
      ok: false,
      error: "Catégorie introuvable : elle a déjà été supprimée.",
    });
    expect(await allNames()).toEqual(["Courses"]);
  });

  it("importent des catégories, avec les erreurs ligne par ligne", async () => {
    await addCategory("Courses");
    await addCategory("Énergie");
    const fd = new FormData();
    const csv = [
      "Nom,Couleur,Active",
      "Transport,#abc,Oui",
      "courses,,",
      "Loyer,rouge,",
      "Eau,,peut-être",
      "transport,,",
      "  Frais   bancaires ,,non",
      "energie,,",
    ].join("\n");
    fd.set("file", new File([csv], "categories.csv"));
    const res = await previewCategoryImport(fd);
    if (!res.ok || !res.data) throw new Error("aperçu refusé");
    expect(res.data.rows).toEqual([
      { line: 2, name: "Transport", color: "#aabbcc", isActive: true },
      { line: 7, name: "Frais bancaires", color: expect.stringMatching(/^#[0-9a-f]{6}$/), isActive: false },
    ]);
    expect(res.data.errors.map((e) => e.line)).toEqual([3, 4, 5, 6, 8]);
    expect(res.data.errors.at(-1)).toEqual({ line: 8, message: "« energie » existe déjà (« Énergie »)." });

    expect(await commitCategoryImport(res.data.rows)).toMatchObject({ ok: true, data: { count: 2 } });
    expect(await allNames()).toEqual(["Courses", "Frais bancaires", "Transport", "Énergie"]);
    // Un second envoi des mêmes lignes n'ajoute rien.
    expect(await commitCategoryImport(res.data.rows)).toEqual({ ok: false, error: "Ces catégories existent déjà." });
  });
});
