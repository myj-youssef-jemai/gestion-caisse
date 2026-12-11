import type { NextRequest } from "next/server";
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
import { listAllRevenues, parseRevenueFilters } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** GET /api/revenues/export?from=YYYY-MM-DD&to=YYYY-MM-DD → .xlsx */
export async function GET(request: NextRequest) {
  const auth = await authenticateApi();
  if (auth.error) return auth.error;

  const { from, to } = parseRevenueFilters(request.nextUrl.searchParams);
  const rows = await listAllRevenues({ from, to });

  const wb = newWorkbook();
  const ws = addSheet(
    wb,
    "Revenus",
    [
      { header: "ID", key: "id", width: 8 },
      { header: "Date", key: "date", width: 12, numFmt: DATE_FMT },
      { header: "Montant TTC", key: "amount", width: 16, numFmt: AMOUNT_FMT },
      { header: "Note", key: "note", width: 50 },
    ],
    rows.map((r) => ({ id: r.id, date: excelDate(r.date), amount: r.amountMillis / 1000, note: r.note ?? "" })),
  );
  addFooter(ws, { date: "Total", amount: rows.reduce((s, r) => s + r.amountMillis, 0) / 1000 }, [
    periodLabel(from, to),
  ]);

  const suffix = [from, to].filter(Boolean).join("_");
  return xlsxResponse(wb, `revenus${suffix ? `_${suffix}` : ""}.xlsx`);
}
