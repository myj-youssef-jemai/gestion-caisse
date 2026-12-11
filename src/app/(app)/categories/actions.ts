"use server";

import { count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, isUniqueViolation } from "@/db";
import { categories, transactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { categoryKey, cleanCategoryName, NAME_TAKEN } from "@/lib/categories";
import { HEX_COLOR_RE, normalizeHex, pickPresetColor } from "@/lib/colors";
import { cellBool, INVALID_IMPORT, parseImportRows, previewImport, str } from "@/lib/excel-import";
import type { ImportError, ImportPreview } from "@/lib/import";
import { CATEGORY_NAME_MAX } from "@/lib/limits";
import type { ActionResult } from "@/lib/utils";

const nameSchema = z
  .string()
  .transform(cleanCategoryName)
  .pipe(z.string().min(1, "Le nom est requis.").max(CATEGORY_NAME_MAX, `${CATEGORY_NAME_MAX} caractères maximum.`));

const categorySchema = z.object({
  id: z.number().int().positive().optional(),
  name: nameSchema,
  color: z.string().regex(HEX_COLOR_RE, "Couleur hexadécimale invalide (ex. #2a78d6)."),
  isActive: z.boolean(),
});

/** Noms existants, par clé de comparaison (accents, majuscules et espaces ignorés). */
async function existingNames() {
  const rows = await db.select({ id: categories.id, name: categories.name }).from(categories);
  return new Map(rows.map((c) => [categoryKey(c.name), c]));
}

export async function saveCategory(input: z.input<typeof categorySchema>): Promise<ActionResult> {
  await requireUser();
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Données invalides." };
  const { id, name, isActive } = parsed.data;
  const color = parsed.data.color.toLowerCase();
  const same = (await existingNames()).get(categoryKey(name));
  if (same && same.id !== id) return { ok: false, error: NAME_TAKEN };

  try {
    if (id) {
      const updated = await db
        .update(categories)
        .set({ name, color, isActive, updatedAt: new Date().toISOString() })
        .where(eq(categories.id, id))
        .returning({ id: categories.id });
      if (!updated.length) return { ok: false, error: "Catégorie introuvable." };
    } else {
      await db.insert(categories).values({ name, color, isActive });
    }
  } catch (e) {
    // Même nom enregistré au même instant par ailleurs.
    if (isUniqueViolation(e)) return { ok: false, error: NAME_TAKEN };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: id ? "Catégorie modifiée." : "Catégorie créée." };
}

export async function setCategoryActive(id: number, isActive: boolean): Promise<ActionResult> {
  await requireUser();
  const updated = await db
    .update(categories)
    .set({ isActive, updatedAt: new Date().toISOString() })
    .where(eq(categories.id, id))
    .returning({ id: categories.id });
  if (!updated.length) return { ok: false, error: "Catégorie introuvable." };
  revalidatePath("/", "layout");
  return { ok: true, message: isActive ? "Catégorie activée." : "Catégorie désactivée." };
}

/** Suppression refusée si des transactions y sont rattachées (on propose alors de la désactiver). */
export async function deleteCategory(id: number): Promise<ActionResult> {
  await requireUser();
  const [{ n }] = await db.select({ n: count() }).from(transactions).where(eq(transactions.categoryId, id));
  if (n > 0) {
    return {
      ok: false,
      error: `${n} transaction(s) utilisent cette catégorie : désactivez-la plutôt que de la supprimer.`,
    };
  }
  const deleted = await db.delete(categories).where(eq(categories.id, id)).returning({ id: categories.id });
  // Liste rafraîchie dans tous les cas : déjà supprimée ailleurs (autre appareil), elle disparaît aussi.
  revalidatePath("/", "layout");
  if (!deleted.length) return { ok: false, error: "Catégorie introuvable : elle a déjà été supprimée." };
  return { ok: true, message: "Catégorie supprimée." };
}

/* ------------------------------------------------------------------ */
/* Import Excel                                                         */
/* ------------------------------------------------------------------ */

export type CategoryImportRow = { line: number; name: string; color: string; isActive: boolean };

export async function previewCategoryImport(
  formData: FormData,
): Promise<ActionResult<ImportPreview<CategoryImportRow>>> {
  await requireUser();
  return previewImport(
    formData,
    {
      name: {
        label: "Nom",
        required: true,
        aliases: ["nom", "name", "categorie", "libelle", "nom de la categorie", "rubrique", "intitule"],
      },
      color: {
        label: "Couleur",
        hint: "Facultatif, format #RRGGBB",
        aliases: ["couleur", "color", "couleur hex", "couleur hexadecimale", "hex"],
      },
      isActive: {
        label: "Active",
        hint: "Facultatif, Oui / Non (Oui par défaut)",
        aliases: ["active", "actif", "isactive", "statut", "etat"],
      },
    },
    async (sheetRows) => {
      const taken = await existingNames();
      const seen = new Set<string>();
      const rows: CategoryImportRow[] = [];
      const errors: ImportError[] = [];
      const fail = (line: number, message: string) => errors.push({ line, message });

      for (const r of sheetRows) {
        const parsedName = nameSchema.safeParse(str(r.cells.name));
        if (!parsedName.success) {
          fail(r.line, parsedName.error.issues[0].message);
          continue;
        }
        const name = parsedName.data;
        const key = categoryKey(name);
        const same = taken.get(key);
        if (same) {
          fail(r.line, same.name === name ? `« ${name} » existe déjà.` : `« ${name} » existe déjà (« ${same.name} »).`);
          continue;
        }
        if (seen.has(key)) {
          fail(r.line, `« ${name} » apparaît plusieurs fois dans le fichier.`);
          continue;
        }
        const rawColor = str(r.cells.color);
        const color = rawColor ? normalizeHex(rawColor) : pickPresetColor(taken.size + rows.length);
        if (!color) {
          fail(r.line, `Couleur « ${rawColor} » invalide (format #RRGGBB).`);
          continue;
        }
        const isActive = cellBool(r.cells.isActive, true);
        if (isActive === null) {
          fail(r.line, `Valeur « ${str(r.cells.isActive)} » invalide pour Active (Oui / Non).`);
          continue;
        }
        seen.add(key);
        rows.push({ line: r.line, name, color, isActive });
      }
      return { rows, errors };
    },
  );
}

const importRowSchema = z.object({
  line: z.number(),
  name: nameSchema,
  color: z.string().regex(HEX_COLOR_RE),
  isActive: z.boolean(),
});

export async function commitCategoryImport(rows: CategoryImportRow[]): Promise<ActionResult<{ count: number }>> {
  await requireUser();
  const data = parseImportRows(importRowSchema, rows);
  if (!data) return { ok: false, error: INVALID_IMPORT };

  // Noms déjà pris, et doublons à l'intérieur de l'envoi : une seule catégorie par clé.
  const keys = new Set((await existingNames()).keys());
  const toInsert = data.filter((r) => {
    const key = categoryKey(r.name);
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
  if (!toInsert.length) return { ok: false, error: "Ces catégories existent déjà." };

  try {
    await db
      .insert(categories)
      .values(toInsert.map(({ name, color, isActive }) => ({ name, color: color.toLowerCase(), isActive })));
  } catch (e) {
    if (isUniqueViolation(e))
      return { ok: false, error: "Une de ces catégories vient d'être créée. Rechargez le fichier." };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true, data: { count: toInsert.length }, message: `${toInsert.length} catégorie(s) importée(s).` };
}
