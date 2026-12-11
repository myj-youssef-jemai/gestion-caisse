import { authenticateApi } from "@/lib/api";
import { today } from "@/lib/dates";
import { addSheet, AMOUNT_FMT, newWorkbook, xlsxResponse } from "@/lib/excel-export";
import { listCategoriesWithStats } from "@/lib/queries";

export const dynamic = "force-dynamic";

/** GET /api/categories/export → liste des catégories (.xlsx) */
export async function GET() {
  const auth = await authenticateApi();
  if (auth.error) return auth.error;

  const rows = await listCategoriesWithStats();
  const wb = newWorkbook();
  const ws = addSheet(
    wb,
    "Catégories",
    [
      { header: "ID", key: "id", width: 8 },
      { header: "Nom", key: "name", width: 32 },
      { header: "Couleur", key: "color", width: 12 },
      { header: "Active", key: "active", width: 10 },
      { header: "Nb transactions", key: "txCount", width: 16 },
      { header: "Total dépenses TTC", key: "total", width: 20, numFmt: AMOUNT_FMT },
    ],
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      color: r.color,
      active: r.isActive ? "Oui" : "Non",
      txCount: r.txCount,
      total: r.total / 1000,
    })),
  );
  // Pastille de couleur dans la cellule « Couleur »
  rows.forEach((r, i) => {
    const cell = ws.getCell(i + 2, 3);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${r.color.slice(1).toUpperCase()}` } };
    cell.font = { color: { argb: "FFFFFFFF" } };
  });
  return xlsxResponse(wb, `categories-${today()}.xlsx`);
}
