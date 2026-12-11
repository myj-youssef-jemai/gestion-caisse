import { describe, expect, it } from "vitest";
import { formatDate, millisToInput, parseAmountInput, parseDecimal, toMillis } from "./format";

describe("parseDecimal", () => {
  it.each([
    ["12,5", 12.5],
    ["12.5", 12.5],
    ["1 234,567", 1234.567],
    ["1.234,567", 1234.567],
    ["1,234.567", 1234.567],
    ["125 DT", 125],
    ["-3,2", -3.2],
    [42, 42],
  ])("%j → %d", (input, expected) => {
    expect(parseDecimal(input)).toBe(expected);
  });

  it.each(["", "abc", "12,5,3x", null, undefined, {}])("%j → NaN", (input) => {
    expect(parseDecimal(input)).toBeNaN();
  });
});

describe("parseAmountInput", () => {
  it("convertit en millièmes sans erreur d'arrondi", () => {
    expect(parseAmountInput("125,5")).toEqual({ ok: true, millis: 125_500 });
    expect(parseAmountInput("0,001")).toEqual({ ok: true, millis: 1 });
    expect(parseAmountInput("1 250,750")).toEqual({ ok: true, millis: 1_250_750 });
    // 0,1 + 0,2 en virgule flottante ≠ 0,3 : le passage en entiers doit rester exact.
    expect(parseAmountInput("0,3")).toEqual({ ok: true, millis: 300 });
  });

  it("refuse plus de 3 décimales", () => {
    expect(parseAmountInput("1,2345")).toEqual({ ok: false, error: "3 chiffres maximum après la virgule." });
  });

  it.each([
    ["", "Le montant est requis."],
    ["   ", "Le montant est requis."],
    ["abc", "Montant invalide."],
    ["0", "Le montant doit être supérieur à 0."],
    ["-5", "Le montant doit être supérieur à 0."],
    ["1000000000000", "Montant trop élevé."],
  ])("%j → %s", (input, error) => {
    expect(parseAmountInput(input)).toEqual({ ok: false, error });
  });
});

describe("conversions d'affichage", () => {
  it("toMillis arrondit au millième", () => {
    expect(toMillis(12.3456)).toBe(12_346);
    expect(toMillis(0.1 + 0.2)).toBe(300);
  });

  it("millisToInput redonne une valeur de champ à la française", () => {
    expect(millisToInput(12_345)).toBe("12,345");
    expect(millisToInput(1_000)).toBe("1,000");
  });

  it("formatDate passe de ISO à JJ/MM/AAAA", () => {
    expect(formatDate("2026-11-05")).toBe("05/11/2026");
  });
});
