"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { revenues } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { isValidISODate } from "@/lib/dates";
import { cellAmount, cellDate, INVALID_IMPORT, parseImportRows, previewImport, str } from "@/lib/excel-import";
import { parseAmountInput } from "@/lib/format";
import type { ImportError, ImportPreview } from "@/lib/import";
import { NOTE_MAX } from "@/lib/limits";
import { chunks, type ActionResult } from "@/lib/utils";

const revenueSchema = z.object({
  id: z.number().int().positive().optional(),
  date: z.string().refine(isValidISODate, "Date invalide."),
  amount: z.string(),
  note: z.string().trim().max(NOTE_MAX, `Note : ${NOTE_MAX} caractères maximum.`).optional(),
});

export async function saveRevenue(input: z.input<typeof revenueSchema>): Promise<ActionResult> {
  await requireUser();
  const parsed = revenueSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };
  const { id, date } = parsed.data;
  const amount = parseAmountInput(parsed.data.amount);
  if (!amount.ok) return amount;
  const values = { date, amountMillis: amount.millis, note: parsed.data.note || null };

  if (id) {
    const updated = await db
      .update(revenues)
      .set({ ...values, updatedAt: new Date().toISOString() })
      .where(eq(revenues.id, id))
      .returning({ id: revenues.id });
    if (!updated.length) return { ok: false, error: "Revenu introuvable." };
  } else {
    await db.insert(revenues).values(values);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Revenu modifié." : "Revenu enregistré." };
}

export async function deleteRevenue(id: number): Promise<ActionResult> {
  await requireUser();
  const deleted = await db.delete(revenues).where(eq(revenues.id, id)).returning({ id: revenues.id });
  // Liste rafraîchie dans tous les cas : déjà supprimé ailleurs (autre appareil), il disparaît aussi.
  revalidatePath("/", "layout");
  if (!deleted.length) return { ok: false, error: "Revenu introuvable : il a déjà été supprimé." };
  return { ok: true, message: "Revenu supprimé." };
}

/* ------------------------------------------------------------------ */
/* Import Excel                                                         */
/* ------------------------------------------------------------------ */

export type RevenueImportRow = { line: number; date: string; amountMillis: number; note: string | null };

export async function previewRevenueImport(formData: FormData): Promise<ActionResult<ImportPreview<RevenueImportRow>>> {
  await requireUser();
  return previewImport(
    formData,
    {
      date: {
        label: "Date",
        kind: "date",
        required: true,
        aliases: ["date", "jour", "date revenu", "date operation", "date encaissement", "date vente"],
      },
      amount: {
        label: "Montant TTC",
        required: true,
        hint: "Montant positif, 3 décimales max.",
        aliases: ["montant", "montant ttc", "amount", "total", "total ttc", "ttc", "credit", "recette", "somme"],
      },
      note: {
        label: "Note",
        hint: "Facultatif",
        aliases: ["note", "notes", "commentaire", "remarque", "description", "libelle", "designation"],
      },
    },
    (sheetRows, { dateOrder }) => {
      const rows: RevenueImportRow[] = [];
      const errors: ImportError[] = [];
      for (const r of sheetRows) {
        const date = cellDate(r.cells.date, dateOrder);
        const amount = cellAmount(r.cells.amount);
        const note = str(r.cells.note);
        if (!date) errors.push({ line: r.line, message: `Date « ${str(r.cells.date)} » invalide.` });
        else if (!amount.ok) errors.push({ line: r.line, message: amount.error });
        else if (note.length > NOTE_MAX) {
          errors.push({ line: r.line, message: `Note trop longue (${NOTE_MAX} caractères maximum).` });
        } else rows.push({ line: r.line, date, amountMillis: amount.millis, note: note || null });
      }
      return { rows, errors };
    },
  );
}

const importRowSchema = z.object({
  line: z.number(),
  date: z.string().refine(isValidISODate),
  amountMillis: z.number().int().positive(),
  note: z.string().max(NOTE_MAX).nullable(),
});

export async function commitRevenueImport(rows: RevenueImportRow[]): Promise<ActionResult<{ count: number }>> {
  await requireUser();
  const data = parseImportRows(importRowSchema, rows);
  if (!data) return { ok: false, error: INVALID_IMPORT };
  await db.transaction(async (tx) => {
    for (const part of chunks(data, 500)) {
      await tx.insert(revenues).values(part.map(({ date, amountMillis, note }) => ({ date, amountMillis, note })));
    }
  });
  revalidatePath("/", "layout");
  return { ok: true, data: { count: data.length }, message: `${data.length} revenu(s) importé(s).` };
}
