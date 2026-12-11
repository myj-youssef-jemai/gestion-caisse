import "server-only";
import ExcelJS from "exceljs";
import Papa from "papaparse";
import { z } from "zod";
import { isValidISODate } from "./dates";
import { parseDecimal, toMillis } from "./format";
import type { ColumnMapping, DateOrder, ImportPreview, MappingInfo } from "./import";
import { AMOUNT_MAX, fileTooLargeMessage, MAX_IMPORT_BYTES, MAX_IMPORT_ROWS } from "./limits";
import { normalizeKey, type ActionResult } from "./utils";

/** Import refusé, avec un message affichable tel quel à l'utilisateur. */
export class ImportRejected extends Error {}

/* ------------------------------------------------------------------ */
/* Déroulé commun d'un import (Server Actions)                          */
/* ------------------------------------------------------------------ */

export function checkImportFile(file: unknown): { ok: true; file: File } | { ok: false; error: string } {
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choisissez un fichier." };
  if (file.size > MAX_IMPORT_BYTES) return { ok: false, error: fileTooLargeMessage(file.size) };
  const name = file.name.toLowerCase();
  if (!name.endsWith(".xlsx") && !name.endsWith(".csv")) {
    return { ok: false, error: "Format non pris en charge : utilisez un fichier Excel (.xlsx) ou CSV." };
  }
  return { ok: true, file };
}

type Resolved<T> = Pick<ImportPreview<T>, "rows" | "errors" | "values">;

/**
 * Aperçu d'un import : contrôle du fichier, lecture, correspondance des colonnes, puis `resolve`
 * transforme les lignes lues en lignes à importer (ou en erreurs ligne par ligne).
 */
export async function previewImport<F extends string, T>(
  formData: FormData,
  fields: Record<F, FieldSpec>,
  resolve: (
    rows: RawRow<F>[],
    ctx: { dateOrder: DateOrder; values: Record<string, string> },
  ) => Resolved<T> | Promise<Resolved<T>>,
): Promise<ActionResult<ImportPreview<T>>> {
  const check = checkImportFile(formData.get("file"));
  if (!check.ok) return check;
  try {
    const options = importOptions(formData);
    const sheet = await readSheet(check.file, fields, options);
    if (sheet.needsMapping)
      return { ok: true, data: { rows: [], errors: [], mapping: sheet.info, needsMapping: true } };
    const resolved = await resolve(sheet.rows, { dateOrder: sheet.dateOrder, values: options.values });
    return { ok: true, data: { ...resolved, mapping: sheet.info } };
  } catch (e) {
    if (e instanceof ImportRejected) return { ok: false, error: e.message };
    throw e;
  }
}

export const INVALID_IMPORT = "Données d'import invalides. Rechargez le fichier.";

/** Revalide les lignes renvoyées par le navigateur avant enregistrement (null si invalides). */
export function parseImportRows<S extends z.ZodType>(schema: S, rows: unknown): z.output<S>[] | null {
  const parsed = z.array(schema).min(1).max(MAX_IMPORT_ROWS).safeParse(rows);
  return parsed.success ? parsed.data : null;
}

/* ------------------------------------------------------------------ */
/* Lecture et correspondance des colonnes                               */
/* ------------------------------------------------------------------ */

export type RawRow<F extends string> = { line: number; cells: Partial<Record<F, unknown>> };

/** Description d'un champ attendu : libellé, intitulés de colonne reconnus automatiquement, etc. */
export type FieldSpec = { label: string; aliases: string[]; required?: boolean; hint?: string; kind?: "date" };

export type SheetResult<F extends string> =
  | { needsMapping: true; info: MappingInfo }
  | { needsMapping: false; info: MappingInfo; rows: RawRow<F>[]; dateOrder: DateOrder };

type GridRow = { line: number; values: unknown[] };

const HEADER_SCAN = 20;
const SAMPLE_COUNT = 3;

function cellValue(v: ExcelJS.CellValue): unknown {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("result" in v) return cellValue(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return v.text;
    if ("error" in v) return null;
  }
  return v;
}

/** Toutes les lignes non vides de la première feuille (ou du CSV), avec leur numéro de ligne d'origine. */
async function readGrid(file: File): Promise<GridRow[]> {
  const grid: GridRow[] = [];
  if (file.name.toLowerCase().endsWith(".csv")) {
    const text = (await file.text()).replace(/^﻿/, "");
    // Séparateur (« ; » pour les exports Excel français) deviné sans les lignes vides, qui faussent
    // la détection sur les petits fichiers ; la lecture les garde pour conserver les numéros de ligne.
    const { delimiter } = Papa.parse(text, { preview: 50, skipEmptyLines: "greedy" }).meta;
    Papa.parse<string[]>(text, { delimiter, skipEmptyLines: false }).data.forEach((values, i) =>
      grid.push({ line: i + 1, values }),
    );
  } else {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(await file.arrayBuffer());
    } catch {
      throw new ImportRejected("Fichier Excel illisible ou corrompu.");
    }
    const ws = wb.worksheets[0];
    if (!ws) throw new ImportRejected("Le classeur ne contient aucune feuille.");
    ws.eachRow({ includeEmpty: false }, (row, line) => {
      const values: unknown[] = [];
      row.eachCell({ includeEmpty: false }, (cell, c) => (values[c - 1] = cellValue(cell.value)));
      grid.push({ line, values });
    });
  }
  const rows = grid.filter((r) => r.values.some((v) => str(v) !== ""));
  if (!rows.length) throw new ImportRejected("Le fichier est vide.");
  return rows;
}

function columnLetter(i: number) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const isTextHeader = (v: unknown) => {
  const s = str(v);
  return s !== "" && !(v instanceof Date) && typeof v !== "number" && !Number.isFinite(parseDecimal(s));
};

/**
 * Propose une colonne pour chaque champ à partir d'une ligne d'en-têtes.
 * `exact` : intitulé connu (alias ou correspondance mémorisée) ; sinon, intitulé qui contient un alias.
 */
function guessColumns<F extends string>(
  headers: unknown[],
  fields: Record<F, FieldSpec>,
  remembered: Partial<Record<F, string>>,
) {
  const keys = Object.keys(fields) as F[];
  const columns = Object.fromEntries(keys.map((k) => [k, null])) as Record<F, number | null>;
  const exact = new Set<F>();
  const used = new Set<number>();
  const names = Array.from(headers, (h) => normalizeKey(str(h)));

  for (const k of keys) {
    const known = [remembered[k], ...fields[k].aliases].filter((a): a is string => !!a);
    const i = names.findIndex((n, i) => n && !used.has(i) && known.includes(n));
    if (i >= 0) {
      columns[k] = i;
      exact.add(k);
      used.add(i);
    }
  }
  for (const k of keys) {
    if (columns[k] != null) continue;
    const i = names.findIndex(
      (n, i) => n && !used.has(i) && fields[k].aliases.some((a) => a.length >= 3 && ` ${n} `.includes(` ${a} `)),
    );
    if (i >= 0) {
      columns[k] = i;
      used.add(i);
    }
  }
  return { columns, exact };
}

/** JJ/MM ou MM/JJ : déduit des valeurs (un nombre > 12 tranche), JJ/MM par défaut. */
function guessDateOrder(values: unknown[]): DateOrder {
  for (const v of values) {
    if (typeof v !== "string") continue;
    const m = v.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}$/);
    if (!m) continue;
    if (Number(m[1]) > 12) return "dmy";
    if (Number(m[2]) > 12) return "mdy";
  }
  return "dmy";
}

const mappingSchema = z.object({
  headerRow: z.number().int().min(0),
  hasHeader: z.boolean(),
  columns: z.record(z.string(), z.number().int().min(0).nullable()),
  dateOrder: z.enum(["dmy", "mdy"]),
});

/** Options envoyées par le navigateur : correspondance choisie et/ou correspondances mémorisées. */
export function importOptions(formData: FormData) {
  const parse = (key: string) => {
    const raw = formData.get(key);
    if (typeof raw !== "string" || !raw) return undefined;
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return undefined;
    }
  };
  const mapping = mappingSchema.safeParse(parse("mapping"));
  const remembered = z.record(z.string(), z.string().max(100)).safeParse(parse("remembered"));
  const values = z.record(z.string().max(200), z.string().max(100)).safeParse(parse("values"));
  return {
    mapping: mapping.success ? mapping.data : undefined,
    remembered: remembered.success ? remembered.data : undefined,
    /** Associations de valeurs : { valeur normalisée du fichier: valeur de l'application }. */
    values: values.success ? values.data : {},
  };
}

/**
 * Suggère l'option la plus proche d'une valeur inconnue (« energie steg » → « Énergie »,
 * « matiere premiere » → « Matières premières »). Simple proposition, toujours validée par l'utilisateur.
 */
export function suggestMatch(raw: string, options: { value: string; label: string }[]): string | undefined {
  const k = normalizeKey(raw);
  if (!k) return undefined;
  const tokens = (s: string) => s.split(" ").filter((t) => t.length >= 3);
  const close = (a: string, b: string) => a.slice(0, 4) === b.slice(0, 4);
  let best: string | undefined;
  let bestScore = 0;
  for (const o of options) {
    const l = normalizeKey(o.label);
    if (!l) continue;
    let score = 0;
    if (l === k) score = 1000;
    else if (Math.min(l.length, k.length) >= 3 && (k.includes(l) || l.includes(k))) {
      score = 100 + Math.min(l.length, k.length);
    } else {
      const lt = tokens(l);
      score = tokens(k).filter((t) => lt.some((u) => close(t, u))).length * 10;
    }
    if (score > bestScore) {
      bestScore = score;
      best = o.value;
    }
  }
  return best;
}

/**
 * Lit la première feuille d'un .xlsx (ou un .csv) et associe ses colonnes aux champs attendus.
 * - Sans correspondance fournie : détection automatique. Si un champ obligatoire n'est pas reconnu avec
 *   certitude, renvoie `needsMapping` avec une proposition que l'utilisateur valide ou corrige.
 * - Avec correspondance (`options.mapping`) : l'applique, après contrôle.
 */
export async function readSheet<F extends string>(
  file: File,
  fields: Record<F, FieldSpec>,
  options: { mapping?: ColumnMapping; remembered?: Record<string, string> } = {},
): Promise<SheetResult<F>> {
  const grid = await readGrid(file);
  const keys = Object.keys(fields) as F[];
  const required = keys.filter((k) => fields[k].required);
  const remembered = (options.remembered ?? {}) as Partial<Record<F, string>>;
  const invalidMapping = () => new ImportRejected("Correspondance invalide : rechargez le fichier.");

  let mapping: ColumnMapping;
  let confident = false;

  if (options.mapping) {
    mapping = options.mapping;
    if (mapping.headerRow >= grid.length) throw invalidMapping();
  } else {
    // Ligne d'en-têtes : la première qui reconnaît tous les champs obligatoires, sinon la plus prometteuse.
    let best = { row: 0, score: -1, columns: {} as Record<F, number | null> };
    for (let r = 0; r < Math.min(HEADER_SCAN, grid.length); r++) {
      const g = guessColumns(grid[r].values, fields, remembered);
      if (required.every((k) => g.exact.has(k))) {
        best = { row: r, score: Infinity, columns: g.columns };
        confident = true;
        break;
      }
      const found = keys.filter((k) => g.columns[k] != null).length;
      const texts = grid[r].values.filter(isTextHeader).length;
      const score = found * 100 + g.exact.size * 10 + Math.min(texts, 9);
      if (score > best.score) best = { row: r, score, columns: g.columns };
    }
    const dateKey = keys.find((k) => fields[k].kind === "date");
    const dateCol = dateKey ? best.columns[dateKey] : null;
    const dateValues = dateCol == null ? [] : grid.slice(best.row + 1, best.row + 200).map((r) => r.values[dateCol]);
    mapping = { headerRow: best.row, hasHeader: true, columns: best.columns, dateOrder: guessDateOrder(dateValues) };
  }

  const width = Math.max(...grid.slice(mapping.headerRow, mapping.headerRow + 50).map((r) => r.values.length));
  const header = grid[mapping.headerRow].values;
  const after = grid.slice(mapping.headerRow + 1);
  const info: MappingInfo = {
    fields: keys.map((k) => ({
      key: k,
      label: fields[k].label,
      required: !!fields[k].required,
      hint: fields[k].hint,
      kind: fields[k].kind,
    })),
    source: Array.from({ length: width }, (_, i) => ({
      index: i,
      letter: columnLetter(i),
      header: str(header[i]),
      samples: after
        .map((r) => str(r.values[i]))
        .filter(Boolean)
        .slice(0, SAMPLE_COUNT),
    })),
    mapping,
  };

  if (!options.mapping && !confident) return { needsMapping: true, info };

  // Contrôle de la correspondance (celle du navigateur doit être revérifiée).
  const cols = mapping.columns as Partial<Record<string, number | null>>;
  if (Object.keys(cols).some((k) => !keys.includes(k as F))) throw invalidMapping();
  const missing = required.filter((k) => cols[k] == null);
  if (missing.length) {
    throw new ImportRejected(`Colonne à choisir pour : ${missing.map((k) => fields[k].label).join(", ")}.`);
  }
  const chosen = keys.map((k) => cols[k]).filter((c): c is number => c != null);
  if (chosen.some((c) => c >= width)) throw invalidMapping();
  if (new Set(chosen).size !== chosen.length) {
    throw new ImportRejected("Une même colonne est associée à plusieurs champs.");
  }

  const rows: RawRow<F>[] = grid.slice(mapping.hasHeader ? mapping.headerRow + 1 : mapping.headerRow).map((r) => {
    const cells: RawRow<F>["cells"] = {};
    for (const k of keys) {
      const c = cols[k];
      if (c != null) cells[k] = r.values[c];
    }
    return { line: r.line, cells };
  });
  const nonEmpty = rows.filter((r) => Object.values(r.cells).some((v) => str(v) !== ""));
  if (nonEmpty.length > MAX_IMPORT_ROWS) {
    throw new ImportRejected(`Trop de lignes (${nonEmpty.length}). Maximum : ${MAX_IMPORT_ROWS} par import.`);
  }
  return { needsMapping: false, info, rows: nonEmpty, dateOrder: mapping.dateOrder };
}

/* ------------------------------------------------------------------ */
/* Conversion des cellules                                              */
/* ------------------------------------------------------------------ */

export function str(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return cellDate(v) ?? "";
  return String(v).trim();
}

const pad2 = (s: string | number) => String(s).padStart(2, "0");
const isoOrNull = (y: string, m: string, d: string) => {
  const iso = `${y}-${pad2(m)}-${pad2(d)}`;
  return isValidISODate(iso) ? iso : null;
};

/** Date de cellule → YYYY-MM-DD. `order` tranche les dates texte ambiguës (JJ/MM ou MM/JJ). */
export function cellDate(v: unknown, order: DateOrder = "dmy"): string | null {
  if (v instanceof Date) {
    // ExcelJS renvoie les dates en UTC.
    if (isNaN(v.getTime())) return null;
    return `${v.getUTCFullYear()}-${pad2(v.getUTCMonth() + 1)}-${pad2(v.getUTCDate())}`;
  }
  // Numéro de série Excel (jours depuis le 30/12/1899) : de 1954 à 2119.
  if (typeof v === "number") {
    return v > 20000 && v < 80000 ? cellDate(new Date(Math.round((v - 25569) * 86_400_000))) : null;
  }
  const s = String(v ?? "").trim();
  // Année en tête : 2026-11-15, 2026/11/15 (éventuellement suivie d'une heure).
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]\d{1,2}:\d{2}\S*)?$/);
  if (m) return isoOrNull(m[1], m[2], m[3]);
  // Jour et mois en tête : 15/11/2026 ou 11/15/2026 selon `order`, année sur 2 ou 4 chiffres.
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
  if (m) {
    const [day, month] = order === "dmy" ? [m[1], m[2]] : [m[2], m[1]];
    return isoOrNull(m[3].length === 2 ? `20${m[3]}` : m[3], month, day);
  }
  return null;
}

/** Montant TTC positif, arrondi à 3 décimales → millièmes. */
export function cellAmount(v: unknown): { ok: true; millis: number } | { ok: false; error: string } {
  if (!str(v)) return { ok: false, error: "Montant manquant." };
  const n = typeof v === "number" ? v : parseDecimal(str(v));
  if (!Number.isFinite(n)) return { ok: false, error: `Montant « ${str(v)} » invalide.` };
  if (n <= 0) return { ok: false, error: "Le montant doit être supérieur à 0." };
  if (n >= AMOUNT_MAX) return { ok: false, error: "Montant trop élevé." };
  return { ok: true, millis: toMillis(n) };
}

export function cellBool(v: unknown, fallback: boolean): boolean | null {
  if (typeof v === "boolean") return v;
  const k = normalizeKey(str(v));
  if (!k) return fallback;
  if (["oui", "o", "yes", "y", "true", "vrai", "1", "active", "actif"].includes(k)) return true;
  if (["non", "n", "no", "false", "faux", "0", "inactive", "inactif"].includes(k)) return false;
  return null;
}
