/** Types de l'import Excel / CSV, partagés entre le serveur (analyse) et le navigateur (assistant d'import). */

export type ImportError = { line: number; message: string };

/* ---------------- Correspondance des colonnes ---------------- */

/** Champ attendu par l'application. */
export type ImportField = { key: string; label: string; required: boolean; hint?: string; kind?: "date" };
/** Colonne trouvée dans le fichier importé. */
export type SourceColumn = { index: number; letter: string; header: string; samples: string[] };
export type DateOrder = "dmy" | "mdy";
/**
 * Correspondance choisie : pour chaque champ, l'index de la colonne du fichier (ou null).
 * `headerRow` : ligne (index dans le fichier) des en-têtes ; si `hasHeader` est faux, elle contient déjà des données.
 */
export type ColumnMapping = {
  headerRow: number;
  hasHeader: boolean;
  columns: Record<string, number | null>;
  dateOrder: DateOrder;
};
export type MappingInfo = { fields: ImportField[]; source: SourceColumn[]; mapping: ColumnMapping };

/* ---------------- Correspondance des valeurs (ex. catégorie inconnue → catégorie existante) ---------------- */

export type ValueOption = { value: string; label: string; color?: string };
/** Valeur du fichier non reconnue ; `key` = valeur normalisée, identifiant de l'association. */
export type UnmatchedValue = {
  key: string;
  raw: string;
  count: number;
  reason: "unknown" | "inactive";
  suggestion?: string;
  /** Choix propres à cette valeur, proposés en tête de liste (ex. « Créer la catégorie »). */
  actions?: ValueOption[];
};
export type ValueMappingInfo = {
  label: string;
  unmatched: UnmatchedValue[];
  options: ValueOption[];
  /** Associations effectivement utilisées pour cet aperçu (à mémoriser après l'import). */
  applied: Record<string, string>;
};

/** Choix spéciaux dans l'association des valeurs, non mémorisés d'un import à l'autre. */
export const CREATE_CATEGORY = "__create__";
export const REACTIVATE_CATEGORY = "__reactivate__";
export const isSpecialChoice = (v: string) => v === CREATE_CATEGORY || v === REACTIVATE_CATEGORY;

export type ImportPreview<T> = {
  rows: T[];
  errors: ImportError[];
  /** Valeurs à associer (lignes en attente, ni importées ni en erreur). */
  values?: ValueMappingInfo;
  /** Correspondance utilisée (ou proposée si `needsMapping`). */
  mapping?: MappingInfo;
  /** Le fichier ne suit pas le modèle : l'utilisateur doit valider la correspondance des colonnes. */
  needsMapping?: boolean;
};
