import { toISODate } from "./dates";
import { AMOUNT_MAX } from "./limits";

export const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "TND";

/** Les montants sont stockés en millièmes (3 décimales) : 12,345 → 12345 */
const moneyFmt = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: CURRENCY,
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
const moneyCompactFmt = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: CURRENCY,
  notation: "compact",
  maximumFractionDigits: 1,
});
const percentFmt = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });

export function formatMoney(millis: number) {
  return moneyFmt.format(millis / 1000);
}
export function formatMoneyCompact(millis: number) {
  return moneyCompactFmt.format(millis / 1000);
}
export function formatPercent(ratio: number) {
  return percentFmt.format(ratio);
}

/** "2026-11-15" -> "15/11/2026" */
export function formatDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** Instant (ex. "2026-12-03T10:05:00.000Z") -> "03/12/2026 à 11:05", à l'heure locale de l'appareil. */
export function formatDateTime(instant: string) {
  const d = new Date(instant);
  return `${formatDate(toISODate(d))} à ${d.toTimeString().slice(0, 5)}`;
}

const MONTHS_SHORT = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];
const MONTHS_LONG = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

export function formatMonthShort(ym: string) {
  const [y, m] = ym.split("-");
  return `${MONTHS_SHORT[Number(m) - 1]} ${y.slice(2)}`;
}
export function formatMonthLong(ym: string) {
  const [y, m] = ym.split("-");
  return `${MONTHS_LONG[Number(m) - 1]} ${y}`;
}
export function formatDayShort(iso: string) {
  const [, m, d] = iso.split("-");
  return `${Number(d)} ${MONTHS_SHORT[Number(m) - 1]}`;
}

/** Interprète "1 234,567", "1234.567", "12,5" -> nombre, ou NaN. */
export function parseDecimal(input: unknown): number {
  if (typeof input === "number") return input;
  if (typeof input !== "string") return NaN;
  let s = input.replace(/[\s  €$]/g, "").replace(/(DT|TND|EUR|MAD|USD)$/i, "");
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (lastComma > -1) {
    s = s.replace(",", ".");
  }
  return /^-?\d*\.?\d+$/.test(s) ? Number(s) : NaN;
}

export function toMillis(amount: number) {
  return Math.round(amount * 1000);
}

/** 12345 -> "12,345" (valeur de champ de saisie) */
export function millisToInput(millis: number) {
  return (millis / 1000).toFixed(3).replace(".", ",");
}

/**
 * Valide un montant saisi : positif, au plus 3 chiffres après la virgule.
 * Retourne le montant en millièmes ou un message d'erreur.
 */
export function parseAmountInput(input: string): { ok: true; millis: number } | { ok: false; error: string } {
  const clean = input.replace(/[\s  ]/g, "");
  if (!clean) return { ok: false, error: "Le montant est requis." };
  const decimals = clean.match(/[.,](\d+)$/)?.[1];
  if (decimals && decimals.length > 3) {
    return { ok: false, error: "3 chiffres maximum après la virgule." };
  }
  const n = parseDecimal(clean);
  if (!Number.isFinite(n)) return { ok: false, error: "Montant invalide." };
  if (n <= 0) return { ok: false, error: "Le montant doit être supérieur à 0." };
  if (n >= AMOUNT_MAX) return { ok: false, error: "Montant trop élevé." };
  return { ok: true, millis: toMillis(n) };
}
