import "server-only";
import ExcelJS from "exceljs";
import { formatDate } from "./format";
import { MAX_IMPORT_LABEL, MAX_IMPORT_ROWS } from "./limits";

export type SheetColumn = { header: string; key: string; width?: number; numFmt?: string };

export const AMOUNT_FMT = "#,##0.000";
export const DATE_FMT = "dd/mm/yyyy";

export function newWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Gestion des dépenses";
  wb.created = new Date();
  return wb;
}

/** Feuille avec en-tête en gras figé, filtres automatiques et formats de colonnes. */
export function addSheet(wb: ExcelJS.Workbook, name: string, columns: SheetColumn[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width ?? 16,
    style: c.numFmt ? { numFmt: c.numFmt } : {},
  }));
  const head = ws.getRow(1);
  head.font = { bold: true };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F0EC" } };
  rows.forEach((r) => ws.addRow(r));
  if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  return ws;
}

/** Pied d'un export : ligne de total en gras, puis les filtres appliqués en italique. */
export function addFooter(ws: ExcelJS.Worksheet, total: Record<string, unknown>, notes: string[]) {
  ws.addRow(total).font = { bold: true };
  ws.addRow([]);
  for (const note of notes) ws.addRow([note]).font = { italic: true };
}

export function periodLabel(from?: string, to?: string) {
  if (!from && !to) return "Période : toutes";
  return `Période : ${from ? formatDate(from) : "…"} → ${to ? formatDate(to) : "…"}`;
}

export async function xlsxResponse(wb: ExcelJS.Workbook, filename: string) {
  const buf = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Date Excel (UTC, sans heure) depuis YYYY-MM-DD. */
export function excelDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`);
}

/* ------------------------------------------------------------------ */
/* Modèles d'import                                                     */
/* ------------------------------------------------------------------ */

/** Lignes du modèle couvertes par les listes de validation. */
const TEMPLATE_ROWS = 2000;

export const DATE_RULE: ExcelJS.DataValidation = {
  type: "date",
  operator: "greaterThan",
  allowBlank: true,
  formulae: [new Date(Date.UTC(2000, 0, 1))],
  showErrorMessage: true,
  errorTitle: "Date invalide",
  error: "Saisissez une date (JJ/MM/AAAA).",
};

export const AMOUNT_RULE: ExcelJS.DataValidation = {
  type: "decimal",
  operator: "greaterThan",
  allowBlank: true,
  formulae: [0],
  showErrorMessage: true,
  errorTitle: "Montant invalide",
  error: "Saisissez un montant positif (3 décimales maximum).",
};

/** Liste déroulante ; `source` est une liste littérale ("\"Oui,Non\"") ou une plage ('Feuille'!$A$2:$A$9). */
export function listRule(source: string, errorTitle: string, error: string): ExcelJS.DataValidation {
  return { type: "list", allowBlank: true, formulae: [source], showErrorMessage: true, errorTitle, error };
}

/** Applique une règle de validation à une colonne (1 = A) du modèle, sous la ligne d'en-têtes. */
export function validateColumn(ws: ExcelJS.Worksheet, column: number, rule: ExcelJS.DataValidation) {
  for (let r = 2; r <= TEMPLATE_ROWS; r++) ws.getCell(r, column).dataValidation = rule;
}

/** Ajoute une feuille « Instructions » au modèle. */
export function addInstructions(wb: ExcelJS.Workbook, lines: string[]) {
  const ws = wb.addWorksheet("Instructions");
  ws.getColumn(1).width = 100;
  ws.addRow(["Comment remplir ce fichier"]).font = { bold: true, size: 13 };
  ws.addRow([]);
  lines.forEach((l) => (ws.addRow([l]).alignment = { wrapText: true }));
  ws.addRow([]);
  ws.addRow([`Taille maximale du fichier : ${MAX_IMPORT_LABEL} — ${MAX_IMPORT_ROWS} lignes maximum.`]).font = {
    italic: true,
  };
}
