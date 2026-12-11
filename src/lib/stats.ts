/**
 * Calculs de la page Statistiques, séparés de l'affichage pour être testés seuls :
 * séries des graphiques, variation d'une période à l'autre, marge.
 * Montants en millièmes (voir src/db/schema.ts), comme partout dans l'application.
 */
import { addDays, addMonths } from "./dates";

export type Granularity = "day" | "month";

/** Un point des graphiques : une journée (AAAA-MM-JJ) ou un mois (AAAA-MM). */
export type EvolutionPoint = { bucket: string; revenue: number; expense: number; net: number; cumulative: number };

/**
 * Toutes les périodes de l'intervalle, bornes comprises, y compris celles sans aucun mouvement :
 * jours (AAAA-MM-JJ) ou mois (AAAA-MM). Sans elles, les graphiques sauteraient les jours vides.
 */
export function periodBuckets(from: string, to: string, granularity: Granularity): string[] {
  const buckets: string[] = [];
  if (granularity === "day") {
    for (let d = from; d <= to; d = addDays(d, 1)) buckets.push(d);
  } else {
    // addMonths repart du 1er du mois : un intervalle commençant le 31 ne saute pas février.
    for (let m = from; m.slice(0, 7) <= to.slice(0, 7); m = addMonths(m, 1)) buckets.push(m.slice(0, 7));
  }
  return buckets;
}

/**
 * Série des graphiques : revenus, dépenses et résultat de chaque période (0 sans mouvement),
 * et résultat cumulé depuis le début de l'intervalle affiché.
 */
export function evolutionSeries(
  buckets: string[],
  totals: { revenue: Map<string, number>; expense: Map<string, number> },
): EvolutionPoint[] {
  let cumulative = 0;
  return buckets.map((bucket) => {
    const revenue = totals.revenue.get(bucket) ?? 0;
    const expense = totals.expense.get(bucket) ?? 0;
    cumulative += revenue - expense;
    return { bucket, revenue, expense, net: revenue - expense, cumulative };
  });
}

/** En dessous de 0,05 % d'écart, la valeur est considérée stable (l'affichage arrondit à 0,1 %). */
const STABLE = 0.0005;

/**
 * Variation par rapport à la période précédente, relative à sa valeur absolue : un résultat qui passe
 * de −100 à −50 progresse (+50 %). Null sans base de comparaison (période précédente à 0).
 */
export function variation(current: number, previous: number) {
  if (previous === 0) return null;
  const ratio = (current - previous) / Math.abs(previous);
  const trend: "up" | "down" | "flat" = ratio > STABLE ? "up" : ratio < -STABLE ? "down" : "flat";
  return { ratio, trend };
}

/** Marge : part des revenus qui reste après les dépenses. Null sans revenu sur la période. */
export function margin(revenue: number, expense: number) {
  return revenue > 0 ? (revenue - expense) / revenue : null;
}
