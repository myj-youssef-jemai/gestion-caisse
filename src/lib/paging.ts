/** Tailles de page proposées (5 par défaut) ; le paramètre d'URL `size` les sélectionne. */
export const PAGE_SIZES = [5, 10, 20, 50] as const;
export const DEFAULT_PAGE_SIZE = 5;

export function parsePageSize(v?: string | null) {
  const n = Number(v);
  return (PAGE_SIZES as readonly number[]).includes(n) ? n : DEFAULT_PAGE_SIZE;
}
