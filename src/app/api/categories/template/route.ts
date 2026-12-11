import { authenticateApi } from "@/lib/api";
import { addInstructions, addSheet, listRule, newWorkbook, validateColumn, xlsxResponse } from "@/lib/excel-export";
import { CATEGORY_NAME_MAX } from "@/lib/limits";

export const dynamic = "force-dynamic";

/** GET /api/categories/template → modèle d'import des catégories (.xlsx) */
export async function GET() {
  const auth = await authenticateApi();
  if (auth.error) return auth.error;

  const wb = newWorkbook();
  const ws = addSheet(
    wb,
    "Catégories",
    [
      { header: "Nom", key: "name", width: 32 },
      { header: "Couleur", key: "color", width: 14 },
      { header: "Active", key: "active", width: 10 },
    ],
    [
      { name: "Matières premières", color: "#eb6834", active: "Oui" },
      { name: "Transport", color: "#6250d6", active: "Oui" },
      { name: "Ancienne catégorie", color: "#8a8983", active: "Non" },
    ],
  );
  validateColumn(ws, 3, listRule('"Oui,Non"', "Valeur invalide", "Choisissez Oui ou Non."));
  addInstructions(wb, [
    `• Nom : obligatoire, unique (${CATEGORY_NAME_MAX} caractères maximum). Une catégorie déjà existante est ignorée.`,
    "• Couleur : facultative, code hexadécimal #RRGGBB (ex. #2a78d6). Si vide, une couleur est attribuée automatiquement.",
    "• Active : facultatif, Oui ou Non (Oui par défaut).",
    "• Supprimez les lignes d'exemple avant d'importer.",
  ]);
  return xlsxResponse(wb, "modele-import-categories.xlsx");
}
