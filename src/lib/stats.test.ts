import { describe, expect, it } from "vitest";
import { evolutionSeries, margin, periodBuckets, variation } from "./stats";

describe("périodes des graphiques", () => {
  it("jour par jour, bornes comprises, en traversant la fin du mois", () => {
    expect(periodBuckets("2026-11-29", "2026-12-02", "day")).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
  });

  it("un seul jour", () => {
    expect(periodBuckets("2026-12-03", "2026-12-03", "day")).toEqual(["2026-12-03"]);
  });

  it("mois par mois, en traversant l'année, sans sauter février depuis un 31", () => {
    expect(periodBuckets("2026-12-31", "2027-03-01", "month")).toEqual(["2026-12", "2027-01", "2027-02", "2027-03"]);
  });
});

describe("série des graphiques", () => {
  it("met 0 aux périodes sans mouvement et cumule le résultat", () => {
    const series = evolutionSeries(["2026-12-01", "2026-12-02", "2026-12-03"], {
      revenue: new Map([
        ["2026-12-01", 10_000],
        ["2026-12-03", 4_000],
      ]),
      expense: new Map([["2026-12-02", 3_500]]),
    });
    expect(series).toEqual([
      { bucket: "2026-12-01", revenue: 10_000, expense: 0, net: 10_000, cumulative: 10_000 },
      { bucket: "2026-12-02", revenue: 0, expense: 3_500, net: -3_500, cumulative: 6_500 },
      { bucket: "2026-12-03", revenue: 4_000, expense: 0, net: 4_000, cumulative: 10_500 },
    ]);
  });
});

describe("variation par rapport à la période précédente", () => {
  it("hausse, baisse", () => {
    expect(variation(150, 100)).toEqual({ ratio: 0.5, trend: "up" });
    expect(variation(50, 100)).toEqual({ ratio: -0.5, trend: "down" });
  });

  it("un résultat négatif qui se réduit est une hausse", () => {
    expect(variation(-50, -100)).toEqual({ ratio: 0.5, trend: "up" });
  });

  it("stable sous 0,05 % d'écart", () => {
    expect(variation(100_040, 100_000)?.trend).toBe("flat");
    expect(variation(100_060, 100_000)?.trend).toBe("up");
  });

  it("pas de comparaison possible quand la période précédente est à 0", () => {
    expect(variation(100, 0)).toBeNull();
  });
});

describe("marge", () => {
  it("part des revenus restante ; aucune sans revenu", () => {
    expect(margin(1_000, 250)).toBe(0.75);
    expect(margin(1_000, 1_500)).toBe(-0.5);
    expect(margin(0, 100)).toBeNull();
  });
});
