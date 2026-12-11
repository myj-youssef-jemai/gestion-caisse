import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, addMonths, daysBetween, endOfMonth, isValidISODate, startOfWeek, today } from "./dates";
import { presetRange, resolvePeriod } from "./periods";

describe("dates ISO", () => {
  it.each(["2026-02-28", "2024-02-29", "2026-12-31"])("%s est valide", (d) => {
    expect(isValidISODate(d)).toBe(true);
  });

  it.each(["2026-02-29", "2026-13-01", "2026-1-5", "15/11/2026", "", 20261115, null])("%j est invalide", (d) => {
    expect(isValidISODate(d)).toBe(false);
  });

  it("additionne jours et mois en traversant les fins de mois et d'année", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-01");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-01");
    expect(endOfMonth("2024-02-10")).toBe("2024-02-29");
    expect(daysBetween("2026-03-28", "2026-04-02")).toBe(5);
  });

  it("la semaine commence le lundi", () => {
    expect(startOfWeek("2026-11-23")).toBe("2026-11-23"); // lundi
    expect(startOfWeek("2026-11-29")).toBe("2026-11-23"); // dimanche
  });
});

describe("périodes", () => {
  afterEach(() => vi.useRealTimers());

  it("raccourcis : aujourd'hui, semaine, mois, année", () => {
    const t = "2026-11-25";
    expect(presetRange("today", t)).toEqual({ from: t, to: t });
    expect(presetRange("week", t)).toEqual({ from: "2026-11-23", to: "2026-11-29" });
    expect(presetRange("month", t)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(presetRange("year", t)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });

  it("compare le mois en cours au mois précédent, par défaut", () => {
    vi.useFakeTimers({ now: new Date(2026, 2, 15, 12) });
    const p = resolvePeriod({});
    expect(p).toMatchObject({ key: "month", from: "2026-03-01", to: "2026-03-31" });
    expect(p).toMatchObject({ prevFrom: "2026-02-01", prevTo: "2026-02-28", granularity: "day" });
  });

  it("période personnalisée : période précédente de même durée, par mois au-delà de 2 mois", () => {
    const short = resolvePeriod({ period: "custom", from: "2026-11-10", to: "2026-11-19" });
    expect(short).toMatchObject({ prevFrom: "2026-10-31", prevTo: "2026-11-09", granularity: "day" });
    const long = resolvePeriod({ period: "custom", from: "2026-01-01", to: "2026-06-30" });
    expect(long.granularity).toBe("month");
  });

  it("période personnalisée invalide → mois en cours", () => {
    expect(resolvePeriod({ period: "custom", from: "2026-11-19", to: "2026-11-10" }).key).toBe("month");
  });
});

describe("aujourd'hui, à l'heure de Tunis", () => {
  const serverTz = process.env.TZ;
  afterEach(() => {
    process.env.TZ = serverTz;
    vi.useRealTimers();
  });

  it("serveur en UTC à 23 h 30 le 30 novembre : à Tunis, on est déjà le 1er décembre", () => {
    process.env.TZ = "UTC"; // serveur réglé en UTC
    vi.useFakeTimers({ now: new Date("2026-11-30T23:30:00Z") });
    expect(today()).toBe("2026-12-01");
    expect(resolvePeriod({})).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(resolvePeriod({ period: "year" }).from).toBe("2026-01-01");
  });

  it("nuit du 31 décembre : la nouvelle année commence à minuit à Tunis", () => {
    process.env.TZ = "UTC";
    vi.useFakeTimers({ now: new Date("2026-12-31T23:15:00Z") });
    expect(resolvePeriod({ period: "year" })).toMatchObject({ from: "2027-01-01", to: "2027-12-31" });
  });

  it("en journée, rien ne change", () => {
    expect(today(new Date("2026-11-24T10:00:00Z"))).toBe("2026-11-24");
  });
});
