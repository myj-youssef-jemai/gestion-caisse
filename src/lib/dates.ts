/** Utilitaires de dates en chaînes YYYY-MM-DD (dates calendaires, sans heure). */

/**
 * Fuseau de l'activité : « aujourd'hui » y est calculé, que le code tourne sur le serveur (souvent réglé en UTC)
 * ou dans le navigateur.
 */
export const TIME_ZONE = process.env.NEXT_PUBLIC_TIME_ZONE || "Africa/Tunis";

const dayParts = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function toISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Date du jour dans le fuseau de l'activité. */
export function today(now = new Date()) {
  const p = Object.fromEntries(dayParts.formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

export function parseISODate(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isValidISODate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toISODate(parseISODate(s)) === s;
}

export function addDays(iso: string, n: number) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function daysBetween(from: string, to: string) {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / 86_400_000);
}

export function startOfMonth(iso: string) {
  return iso.slice(0, 8) + "01";
}

/** Lundi de la semaine qui contient la date. */
export function startOfWeek(iso: string) {
  const day = parseISODate(iso).getDay(); // 0 = dimanche
  return addDays(iso, -((day + 6) % 7));
}

export function endOfMonth(iso: string) {
  const d = parseISODate(startOfMonth(iso));
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  return toISODate(d);
}

export function addMonths(iso: string, n: number) {
  const d = parseISODate(startOfMonth(iso));
  d.setMonth(d.getMonth() + n);
  return toISODate(d);
}
