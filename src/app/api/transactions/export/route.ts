import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { authenticateApi } from "@/lib/api";
import {
  addFooter,
  addSheet,
  AMOUNT_FMT,
  DATE_FMT,
  excelDate,
  newWorkbook,
  periodLabel,
  xlsxResponse,
} from "@/lib/excel-export";
import { listAllTransactions, parseTxFilters } from "@/lib/queries";
import { normalizeKey } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** GET /api/transactions/export?from=YYYY-MM-DD&to=YYYY-MM-DD&category=ID → .xlsx */
export async function GET(request: NextRequest) {
  const auth = await authenticateApi();
  if (auth.error) return auth.error;

  const { from, to, category } = parseTxFilters(request.nextUrl.searchParams);
  const [rows, [cat]] = await Promise.all([
    listAllTransactions({ from, to, category }),
    category ? db.select().from(categories).where(eq(categories.id, category)).limit(1) : [],
  ]);

  const wb = newWorkbook();
  const ws = addSheet(
    wb,
    "Transactions",
    [
      { header: "ID", key: "id", width: 8 },
      { header: "Date", key: "date", width: 12, numFmt: DATE_FMT },
      { header: "Catégorie", key: "category", width: 30 },
      { header: "Montant TTC", key: "amount", width: 16, numFmt: AMOUNT_FMT },
    ],
    rows.map((r) => ({ id: r.id, date: excelDate(r.date), category: r.categoryName, amount: r.amountMillis / 1000 })),
  );
  addFooter(ws, { category: "Total", amount: rows.reduce((s, r) => s + r.amountMillis, 0) / 1000 }, [
    periodLabel(from, to),
    `Catégorie : ${cat?.name ?? "toutes"}`,
  ]);

  const suffix = [from, to, cat && normalizeKey(cat.name).replace(/ /g, "-")].filter(Boolean).join("_");
  return xlsxResponse(wb, `transactions${suffix ? `_${suffix}` : ""}.xlsx`);
}
