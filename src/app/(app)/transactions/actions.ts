"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, isUniqueViolation } from "@/db";
import { categories, transactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { isValidISODate } from "@/lib/dates";
import { ImportRejected, INVALID_IMPORT, parseImportRows, previewImport } from "@/lib/excel-import";
import { parseAmountInput } from "@/lib/format";
import type { ImportPreview } from "@/lib/import";
import { resolveTransactionRows, saveImportedTransactions, type TxImportRow } from "@/lib/transaction-import";
import type { ActionResult } from "@/lib/utils";

const txSchema = z.object({
  id: z.number().int().positive().optional(),
  categoryId: z.number({ error: "Choisissez une catégorie." }).int().positive("Choisissez une catégorie."),
  date: z.string().refine(isValidISODate, "Date invalide."),
  amount: z.string(),
});

export async function saveTransaction(input: z.input<typeof txSchema>): Promise<ActionResult> {
  await requireUser();
  const parsed = txSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };
  const { id, categoryId, date } = parsed.data;

  const amount = parseAmountInput(parsed.data.amount);
  if (!amount.ok) return amount;

  const [cat] = await db.select().from(categories).where(eq(categories.id, categoryId)).limit(1);
  if (!cat) return { ok: false, error: "Catégorie introuvable." };

  if (id) {
    const [current] = await db.select().from(transactions).where(eq(transactions.id, id)).limit(1);
    if (!current) return { ok: false, error: "Transaction introuvable." };
    // Une catégorie inactive peut être conservée sur une transaction existante, pas nouvellement choisie.
    if (!cat.isActive && current.categoryId !== categoryId)
      return { ok: false, error: "Cette catégorie est inactive." };
    await db
      .update(transactions)
      .set({ categoryId, date, amountMillis: amount.millis, updatedAt: new Date().toISOString() })
      .where(eq(transactions.id, id));
  } else {
    if (!cat.isActive) return { ok: false, error: "Cette catégorie est inactive." };
    await db.insert(transactions).values({ categoryId, date, amountMillis: amount.millis });
  }

  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Transaction modifiée." : "Transaction enregistrée." };
}

export async function deleteTransaction(id: number): Promise<ActionResult> {
  await requireUser();
  const deleted = await db.delete(transactions).where(eq(transactions.id, id)).returning({ id: transactions.id });
  // Liste rafraîchie dans tous les cas : déjà supprimée ailleurs (autre appareil), elle disparaît aussi.
  revalidatePath("/", "layout");
  if (!deleted.length) return { ok: false, error: "Transaction introuvable : elle a déjà été supprimée." };
  return { ok: true, message: "Transaction supprimée." };
}

/* ------------------------------------------------------------------ */
/* Import Excel                                                         */
/* ------------------------------------------------------------------ */

export async function previewTransactionImport(formData: FormData): Promise<ActionResult<ImportPreview<TxImportRow>>> {
  await requireUser();
  return previewImport(
    formData,
    {
      date: {
        label: "Date",
        kind: "date",
        required: true,
        aliases: ["date", "jour", "date transaction", "date operation", "date depense", "date facture"],
      },
      category: {
        label: "Catégorie",
        required: true,
        hint: "Nom ou ID d'une catégorie active",
        aliases: ["categorie", "category", "id categorie", "categorie id", "rubrique", "poste", "type depense"],
      },
      amount: {
        label: "Montant TTC",
        required: true,
        hint: "Montant positif, 3 décimales max.",
        aliases: ["montant", "montant ttc", "amount", "total", "total ttc", "ttc", "prix", "debit", "somme"],
      },
    },
    async (rows, { dateOrder, values }) =>
      resolveTransactionRows(rows, await db.select().from(categories), values, dateOrder),
  );
}

const importRowSchema = z
  .object({
    line: z.number(),
    date: z.string().refine(isValidISODate),
    categoryId: z.number().int().positive().nullable(),
    categoryName: z.string(),
    categoryColor: z.string(),
    amountMillis: z.number().int().positive(),
    newCategory: z.boolean().optional(),
    reactivate: z.boolean().optional(),
  })
  .refine((r) => (r.newCategory ? r.categoryId === null : r.categoryId !== null));

export async function commitTransactionImport(rows: TxImportRow[]): Promise<ActionResult<{ count: number }>> {
  await requireUser();
  const data = parseImportRows(importRowSchema, rows);
  if (!data) return { ok: false, error: INVALID_IMPORT };

  try {
    const created = await saveImportedTransactions(data);
    revalidatePath("/", "layout");
    const extra = created ? `, ${created} catégorie(s) créée(s)` : "";
    return { ok: true, data: { count: data.length }, message: `${data.length} transaction(s) importée(s)${extra}.` };
  } catch (e) {
    if (e instanceof ImportRejected) return { ok: false, error: e.message };
    // Catégorie du fichier créée au même instant par ailleurs : rien n'a été enregistré.
    if (isUniqueViolation(e))
      return { ok: false, error: "Une catégorie vient d'être créée entre-temps. Rechargez le fichier." };
    throw e;
  }
}
