import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { authenticateApi } from "@/lib/api";
import { today } from "@/lib/dates";
import {
  addInstructions,
  addSheet,
  AMOUNT_FMT,
  AMOUNT_RULE,
  DATE_FMT,
  DATE_RULE,
  excelDate,
  listRule,
  newWorkbook,
  validateColumn,
  xlsxResponse,
} from "@/lib/excel-export";

export const dynamic = "force-dynamic";

/**
 * GET /api/transactions/template → modèle d'import (.xlsx)
 * La colonne Catégorie propose une liste déroulante des catégories actives.
 */
export async function GET() {
  const auth = await authenticateApi();
  if (auth.error) return auth.error;

  const active = await db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.name));
  const example = active[0]?.name ?? "Nom de catégorie";

  const wb = newWorkbook();
  const ws = addSheet(
    wb,
    "Transactions",
    [
      { header: "Date", key: "date", width: 14, numFmt: DATE_FMT },
      { header: "Catégorie", key: "category", width: 32 },
      { header: "Montant TTC", key: "amount", width: 16, numFmt: AMOUNT_FMT },
    ],
    [
      { date: excelDate(today()), category: example, amount: 125.5 },
      { date: excelDate(today()), category: active[1]?.name ?? example, amount: 18.75 },
    ],
  );

  addSheet(
    wb,
    "Catégories actives",
    [
      { header: "Nom", key: "name", width: 32 },
      { header: "ID", key: "id", width: 8 },
    ],
    active.map((c) => ({ name: c.name, id: c.id })),
  );

  validateColumn(ws, 1, DATE_RULE);
  if (active.length) {
    const range = `'Catégories actives'!$A$2:$A$${active.length + 1}`;
    validateColumn(ws, 2, listRule(range, "Catégorie inconnue", "Choisissez une catégorie active dans la liste."));
  }
  validateColumn(ws, 3, AMOUNT_RULE);

  addInstructions(wb, [
    "• Date : obligatoire, format JJ/MM/AAAA.",
    "• Catégorie : obligatoire, nom (ou ID) d'une catégorie ACTIVE — voir l'onglet « Catégories actives » ou la liste déroulante.",
    "• Montant TTC : obligatoire, nombre positif avec au plus 3 décimales (ex. 125,500). Les valeurs plus précises sont arrondies.",
    "• Supprimez les lignes d'exemple avant d'importer.",
  ]);
  return xlsxResponse(wb, "modele-import-transactions.xlsx");
}
