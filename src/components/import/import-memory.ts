import { isSpecialChoice, type MappingInfo } from "@/lib/import";
import { normalizeKey } from "@/lib/utils";

type Dict = Record<string, string>;

function load(key: string): Dict {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Dict) : {};
  } catch {
    return {};
  }
}

function save(key: string, value: Dict) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* stockage indisponible : sans conséquence */
  }
}

/**
 * Correspondances mémorisées dans ce navigateur, par module d'import (« transactions », « revenus »…) :
 * - colonnes : { champ: intitulé de colonne normalisé } ;
 * - valeurs : { valeur du fichier normalisée: valeur de l'application } (ex. « achat mp » → ID de catégorie).
 */
export function importMemory(module: string) {
  const columnsKey = `caisse:import-mapping:${module}`;
  const valuesKey = `caisse:import-values:${module}`;
  return {
    columns: () => load(columnsKey),
    values: () => load(valuesKey),
    /** Après un import réussi. Seules les associations vers une valeur existante sont retenues (pas « Créer »). */
    remember(info: MappingInfo | null, appliedValues: Dict = {}) {
      if (info?.mapping.hasHeader) {
        const names: Dict = {};
        for (const [field, col] of Object.entries(info.mapping.columns)) {
          const header = col != null ? normalizeKey(info.source[col]?.header ?? "") : "";
          if (header) names[field] = header;
        }
        save(columnsKey, names);
      }
      const kept = Object.entries(appliedValues).filter(([, v]) => !isSpecialChoice(v));
      if (kept.length) save(valuesKey, { ...load(valuesKey), ...Object.fromEntries(kept) });
    },
  };
}
