/** Limites partagées : appliquées dans les formulaires (navigateur) et revérifiées sur le serveur. */

export const CATEGORY_NAME_MAX = 60;
export const NOTE_MAX = 500;
/** Montant TTC maximal (exclu), en unités monétaires. */
export const AMOUNT_MAX = 1e12;

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_LABEL = "2 Mo";
export const MAX_IMPORT_ROWS = 5000;

export function fileTooLargeMessage(bytes: number) {
  const mb = (bytes / 1024 / 1024).toFixed(1).replace(".", ",");
  return `Fichier trop volumineux (${mb} Mo). Taille maximale : ${MAX_IMPORT_LABEL}.`;
}
