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
  newWorkbook,
  validateColumn,
  xlsxResponse,
} from "@/lib/excel-export";
import { NOTE_MAX } from "@/lib/limits";

export const dynamic = "force-dynamic";

/** GET /api/revenues/template → modèle d'import des revenus (.xlsx) */
export async function GET() {
  const auth = await authenticateApi();
  if (auth.error) return auth.error;

  const wb = newWorkbook();
  const ws = addSheet(
    wb,
    "Revenus",
    [
      { header: "Date", key: "date", width: 14, numFmt: DATE_FMT },
      { header: "Montant TTC", key: "amount", width: 16, numFmt: AMOUNT_FMT },
      { header: "Note", key: "note", width: 50 },
    ],
    [
      { date: excelDate(today()), amount: 1250, note: "Ventes de la journée" },
      { date: excelDate(today()), amount: 320.75, note: "" },
    ],
  );
  validateColumn(ws, 1, DATE_RULE);
  validateColumn(ws, 2, AMOUNT_RULE);
  addInstructions(wb, [
    "• Date : obligatoire, format JJ/MM/AAAA.",
    "• Montant TTC : obligatoire, nombre positif avec au plus 3 décimales (ex. 1 250,000).",
    `• Note : facultative, ${NOTE_MAX} caractères maximum.`,
    "• Supprimez les lignes d'exemple avant d'importer.",
  ]);
  return xlsxResponse(wb, "modele-import-revenus.xlsx");
}
