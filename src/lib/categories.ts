import { normalizeKey } from "./utils";

/** Nom de catégorie nettoyé : espaces en trop retirés. */
export const cleanCategoryName = (s: string) => s.trim().replace(/\s+/g, " ");

/**
 * Clé de comparaison des noms : deux noms qui ne diffèrent que par les accents, les majuscules, les espaces
 * ou la ponctuation désignent la même catégorie (« Énergie » = « energie »).
 */
export const categoryKey = (name: string) => normalizeKey(name) || cleanCategoryName(name).toLowerCase();

export const NAME_TAKEN = "Une catégorie porte déjà ce nom.";
