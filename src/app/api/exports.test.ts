import ExcelJS from "exceljs";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/db";
import { revenues, transactions } from "@/db/schema";
import { addCategory, resetDb } from "@/test/db";
import { call, createUser, tokenFor } from "@/test/request";
import { GET as exportCategories } from "./categories/export/route";
import { GET as templateCategories } from "./categories/template/route";
import { GET as exportRevenues } from "./revenues/export/route";
import { GET as templateRevenues } from "./revenues/template/route";
import { GET as exportTransactions } from "./transactions/export/route";
import { GET as templateTransactions } from "./transactions/template/route";

let token: string;

async function workbook(res: Response) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await res.arrayBuffer());
  return wb;
}
const values = (ws: ExcelJS.Worksheet) =>
  ws
    .getSheetValues()
    .filter(Boolean)
    .map((row) => (row as unknown[]).slice(1));

describe("exports et modèles Excel", () => {
  beforeAll(async () => {
    await resetDb();
    token = await tokenFor(await createUser("cliente"));
    const courses = await addCategory("Courses");
    const eau = await addCategory("Eau", false, "#0ea5e9");
    await db.insert(transactions).values([
      { categoryId: courses.id, date: "2026-11-01", amountMillis: 12_500 },
      { categoryId: courses.id, date: "2026-11-20", amountMillis: 7_250 },
      { categoryId: eau.id, date: "2026-11-20", amountMillis: 40_000 },
      { categoryId: courses.id, date: "2026-10-31", amountMillis: 99_000 },
    ]);
    await db.insert(revenues).values({ date: "2026-11-05", amountMillis: 1_150_000, note: "Pension" });
  });

  it("exigent une session", async () => {
    for (const handler of [exportTransactions, exportRevenues, exportCategories, templateTransactions]) {
      expect((await call(handler)).status).toBe(401);
    }
  });

  it("transactions : filtre période + catégorie, total, rappel des filtres, nom de fichier", async () => {
    const { res, status } = await call(exportTransactions, {
      token,
      path: "/api/transactions/export?from=2026-11-01&to=2026-11-30&category=1",
    });
    expect(status).toBe(200);
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="transactions_2026-11-01_2026-11-30_courses.xlsx"',
    );
    const rows = values((await workbook(res)).getWorksheet("Transactions")!);
    expect(rows[0]).toEqual(["ID", "Date", "Catégorie", "Montant TTC"]);
    expect(rows.slice(1, 3).map((r) => [r[2], r[3]])).toEqual([
      ["Courses", 7.25],
      ["Courses", 12.5],
    ]);
    expect(rows[3].slice(2)).toEqual(["Total", 19.75]);
    expect(rows.slice(4).map((r) => r[0])).toEqual(["Période : 01/11/2026 → 30/11/2026", "Catégorie : Courses"]);
  });

  it("transactions : sans filtre, tout l'historique", async () => {
    const { res } = await call(exportTransactions, { token, path: "/api/transactions/export" });
    const rows = values((await workbook(res)).getWorksheet("Transactions")!);
    expect(rows).toHaveLength(1 + 4 + 1 + 2);
    expect(rows[5].slice(2)).toEqual(["Total", 158.75]);
  });

  it("revenus et catégories", async () => {
    const rev = values((await workbook((await call(exportRevenues, { token })).res)).getWorksheet("Revenus")!);
    expect(rev[1].slice(2)).toEqual([1150, "Pension"]);
    const cats = values((await workbook((await call(exportCategories, { token })).res)).getWorksheet("Catégories")!);
    expect(cats.slice(1).map((r) => [r[1], r[3], r[4], r[5]])).toEqual([
      ["Courses", "Oui", 3, 118.75],
      ["Eau", "Non", 1, 40],
    ]);
  });

  it("modèles : feuille d'instructions, catégories actives seulement", async () => {
    const tx = await workbook((await call(templateTransactions, { token })).res);
    expect(tx.worksheets.map((w) => w.name)).toEqual(["Transactions", "Catégories actives", "Instructions"]);
    expect(values(tx.getWorksheet("Catégories actives")!).slice(1)).toEqual([["Courses", 1]]);
    for (const handler of [templateRevenues, templateCategories]) {
      const wb = await workbook((await call(handler, { token })).res);
      expect(wb.getWorksheet("Instructions")).toBeDefined();
    }
  });
});
