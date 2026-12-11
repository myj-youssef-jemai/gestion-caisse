import { formatMoney } from "@/lib/format";

/** Total des lignes affichées (toutes pages confondues), en haut à droite de la liste. */
export function ListTotal({ amountMillis, filtered }: { amountMillis: number; filtered: boolean }) {
  return (
    <div className="flex items-baseline justify-end gap-2 border-t border-line px-5 py-3">
      <span className="text-[13px] text-ink-3">{filtered ? "Total filtré" : "Total"}</span>
      <span className="tabular text-base font-bold text-ink">{formatMoney(amountMillis)}</span>
    </div>
  );
}
