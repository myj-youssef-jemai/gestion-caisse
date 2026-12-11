import { addDays, addMonths, daysBetween, endOfMonth, isValidISODate, startOfMonth, startOfWeek, today } from "./dates";
import type { Granularity } from "./stats";

export const PERIOD_PRESETS = [
  { key: "today", label: "Aujourd'hui" },
  { key: "week", label: "Semaine" },
  { key: "month", label: "Mois" },
  { key: "year", label: "Année" },
] as const;

export type PresetKey = (typeof PERIOD_PRESETS)[number]["key"];
export type PeriodKey = PresetKey | "custom";

/** Bornes (incluses) d'un raccourci : aujourd'hui, semaine (lundi → dimanche), mois ou année en cours. */
export function presetRange(key: PresetKey, t = today()): { from: string; to: string } {
  switch (key) {
    case "today":
      return { from: t, to: t };
    case "week": {
      const from = startOfWeek(t);
      return { from, to: addDays(from, 6) };
    }
    case "month":
      return { from: startOfMonth(t), to: endOfMonth(t) };
    case "year":
      return { from: `${t.slice(0, 4)}-01-01`, to: `${t.slice(0, 4)}-12-31` };
  }
}

export type ResolvedPeriod = {
  key: PeriodKey;
  label: string;
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  prevLabel: string;
  granularity: Granularity;
};

export function resolvePeriod(params: { period?: string; from?: string; to?: string }): ResolvedPeriod {
  const t = today();
  const key = (params.period ?? "month") as PeriodKey;

  if (key === "custom" && isValidISODate(params.from) && isValidISODate(params.to) && params.from <= params.to) {
    const len = daysBetween(params.from, params.to);
    const prevTo = addDays(params.from, -1);
    return {
      key,
      label: "Période personnalisée",
      from: params.from,
      to: params.to,
      prevFrom: addDays(prevTo, -len),
      prevTo,
      prevLabel: "période précédente",
      granularity: len > 62 ? "month" : "day",
    };
  }

  switch (key) {
    case "today": {
      const prev = addDays(t, -1);
      return {
        key,
        label: "Aujourd'hui",
        ...presetRange("today", t),
        prevFrom: prev,
        prevTo: prev,
        prevLabel: "hier",
        granularity: "day",
      };
    }
    case "week": {
      const r = presetRange("week", t);
      return {
        key,
        label: "Cette semaine",
        ...r,
        prevFrom: addDays(r.from, -7),
        prevTo: addDays(r.from, -1),
        prevLabel: "semaine précédente",
        granularity: "day",
      };
    }
    case "year": {
      const y = Number(t.slice(0, 4));
      return {
        key,
        label: "Cette année",
        ...presetRange("year", t),
        prevFrom: `${y - 1}-01-01`,
        prevTo: `${y - 1}-12-31`,
        prevLabel: "année précédente",
        granularity: "month",
      };
    }
    default:
      return {
        key: "month",
        label: "Ce mois",
        ...presetRange("month", t),
        prevFrom: addMonths(t, -1),
        prevTo: endOfMonth(addMonths(t, -1)),
        prevLabel: "mois précédent",
        granularity: "day",
      };
  }
}
