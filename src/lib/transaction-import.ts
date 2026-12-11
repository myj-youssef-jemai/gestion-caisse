import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { categories, transactions } from "@/db/schema";
import { categoryKey, cleanCategoryName } from "./categories";
import { HEX_COLOR_RE, pickPresetColor } from "./colors";
import { cellAmount, cellDate, ImportRejected, str, suggestMatch, type RawRow } from "./excel-import";
import {
  CREATE_CATEGORY,
  REACTIVATE_CATEGORY,
  type DateOrder,
  type ImportError,
  type UnmatchedValue,
  type ValueMappingInfo,
  type ValueOption,
} from "./import";
import { CATEGORY_NAME_MAX } from "./limits";
import { chunks, normalizeKey } from "./utils";

export type TxImportRow = {
  line: number;
  date: string;
  /** null : catégorie à créer lors de l'import (`newCategory`). */
  categoryId: number | null;
  categoryName: string;
  categoryColor: string;
  amountMillis: number;
  /** Catégorie créée à l'import (nom = `categoryName`). */
  newCategory?: boolean;
  /** Catégorie inactive réactivée à l'import. */
  reactivate?: boolean;
};

type Category = { id: number; name: string; color: string; isActive: boolean };

/**
 * Transforme les lignes lues en transactions.
 * Une catégorie inconnue ou inactive n'est pas une erreur : la ligne est mise en attente et la valeur
 * proposée à l'association (`values`), sauf si une association est déjà fournie (`valueMap`) :
 * ID d'une catégorie active, création (`CREATE_CATEGORY`) ou réactivation (`REACTIVATE_CATEGORY`).
 */
export function resolveTransactionRows(
  sheetRows: RawRow<"date" | "category" | "amount">[],
  cats: Category[],
  valueMap: Record<string, string>,
  dateOrder: DateOrder,
): { rows: TxImportRow[]; errors: ImportError[]; values: ValueMappingInfo } {
  const byName = new Map(cats.map((c) => [categoryKey(c.name), c]));
  const byId = new Map(cats.map((c) => [String(c.id), c]));
  const activeById = new Map(cats.filter((c) => c.isActive).map((c) => [String(c.id), c]));
  const choices: ValueOption[] = cats
    .filter((c) => c.isActive)
    .map((c) => ({ value: String(c.id), label: c.name, color: c.color }))
    .sort((a, b) => a.label.localeCompare(b.label, "fr"));

  const rows: TxImportRow[] = [];
  const errors: ImportError[] = [];
  const unmatched = new Map<string, UnmatchedValue>();
  const applied: Record<string, string> = {};
  // Catégories à créer : une seule par valeur normalisée, avec la couleur qu'elle aura.
  const created = new Map<string, { name: string; color: string }>();

  for (const r of sheetRows) {
    const date = cellDate(r.cells.date, dateOrder);
    if (!date) {
      errors.push({ line: r.line, message: `Date « ${str(r.cells.date)} » invalide.` });
      continue;
    }
    const amount = cellAmount(r.cells.amount);
    if (!amount.ok) {
      errors.push({ line: r.line, message: amount.error });
      continue;
    }
    const catKey = str(r.cells.category);
    if (!catKey) {
      errors.push({ line: r.line, message: "Catégorie manquante." });
      continue;
    }
    const base = { line: r.line, date, amountMillis: amount.millis };
    const cat = byName.get(categoryKey(catKey)) ?? byId.get(catKey);
    if (cat?.isActive) {
      rows.push({ ...base, categoryId: cat.id, categoryName: cat.name, categoryColor: cat.color });
      continue;
    }

    const key = normalizeKey(catKey) || catKey;
    const choice = valueMap[key];
    const name = cleanCategoryName(catKey);
    const canCreate = !cat && name.length <= CATEGORY_NAME_MAX;

    if (choice === CREATE_CATEGORY && canCreate) {
      const c = created.get(key) ?? { name, color: pickPresetColor(cats.length + created.size) };
      created.set(key, c);
      applied[key] = choice;
      rows.push({ ...base, categoryId: null, categoryName: c.name, categoryColor: c.color, newCategory: true });
      continue;
    }
    if (choice === REACTIVATE_CATEGORY && cat) {
      applied[key] = choice;
      rows.push({ ...base, categoryId: cat.id, categoryName: cat.name, categoryColor: cat.color, reactivate: true });
      continue;
    }
    const target = choice ? activeById.get(choice) : undefined;
    if (target) {
      applied[key] = String(target.id);
      rows.push({ ...base, categoryId: target.id, categoryName: target.name, categoryColor: target.color });
      continue;
    }

    const u = unmatched.get(key) ?? {
      key,
      raw: cat ? cat.name : name,
      count: 0,
      reason: cat ? ("inactive" as const) : ("unknown" as const),
      suggestion: suggestMatch(catKey, choices),
      actions: cat
        ? [{ value: REACTIVATE_CATEGORY, label: `Réactiver « ${cat.name} »`, color: cat.color }]
        : canCreate
          ? [{ value: CREATE_CATEGORY, label: `+ Créer la catégorie « ${name} »` }]
          : [],
    };
    u.count++;
    unmatched.set(key, u);
  }

  return {
    rows,
    errors,
    values: {
      label: "Catégorie",
      unmatched: [...unmatched.values()].sort((a, b) => b.count - a.count),
      options: choices,
      applied,
    },
  };
}

/**
 * Enregistre les transactions importées, en une seule transaction :
 * crée les catégories demandées, réactive celles choisies, revérifie que tout est actif, puis insère.
 * Renvoie le nombre de catégories créées. Lève `ImportRejected` (message affichable) si l'import est refusé.
 */
export async function saveImportedTransactions(data: TxImportRow[]): Promise<number> {
  return db.transaction(async (tx) => {
    const all = await tx.select().from(categories);
    const byName = new Map(all.map((c) => [categoryKey(c.name), c]));

    // 1. Catégories à créer (une par nom ; si elle existe déjà entre-temps, on la réutilise).
    const newIds = new Map<string, number>();
    let created = 0;
    for (const r of data.filter((r) => r.newCategory)) {
      const key = categoryKey(r.categoryName);
      if (newIds.has(key)) continue;
      const name = cleanCategoryName(r.categoryName);
      if (!key || name.length > CATEGORY_NAME_MAX)
        throw new ImportRejected(`Ligne ${r.line} : nom de catégorie invalide.`);
      const existing = byName.get(key);
      if (existing) {
        if (!existing.isActive)
          await tx.update(categories).set({ isActive: true }).where(eq(categories.id, existing.id));
        newIds.set(key, existing.id);
        continue;
      }
      const color = HEX_COLOR_RE.test(r.categoryColor) ? r.categoryColor : pickPresetColor(all.length + created);
      const [c] = await tx.insert(categories).values({ name, color, isActive: true }).returning({ id: categories.id });
      newIds.set(key, c.id);
      created++;
    }

    // 2. Catégories inactives que l'utilisateur a choisi de réactiver.
    const reactivate = [...new Set(data.filter((r) => r.reactivate).map((r) => r.categoryId!))];
    if (reactivate.length) {
      await tx.update(categories).set({ isActive: true }).where(inArray(categories.id, reactivate));
    }

    // 3. Toutes les catégories utilisées doivent être actives.
    const final = data.map((r) => ({
      line: r.line,
      date: r.date,
      amountMillis: r.amountMillis,
      categoryId: r.newCategory ? newIds.get(categoryKey(r.categoryName))! : r.categoryId!,
    }));
    const ids = [...new Set(final.map((r) => r.categoryId))];
    const active = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.isActive, true), inArray(categories.id, ids)));
    const activeIds = new Set(active.map((c) => c.id));
    const bad = final.find((r) => !activeIds.has(r.categoryId));
    if (bad) {
      throw new ImportRejected(
        `Ligne ${bad.line} : catégorie inexistante ou désactivée entre-temps. Rechargez le fichier.`,
      );
    }

    for (const part of chunks(final, 500)) {
      await tx
        .insert(transactions)
        .values(part.map((r) => ({ date: r.date, categoryId: r.categoryId, amountMillis: r.amountMillis })));
    }
    return created;
  });
}
