"use client";

import { Info } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** `hint` : explication affichée au survol (info-bulle). */
export type LegendItem = { key: string; label: string; color: string; dashed?: boolean; hint?: string };

/** Séries masquées d'un graphique ; la dernière série affichée ne peut pas être masquée. */
export function useSeriesToggle(keys: readonly string[]) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else if (keys.filter((k) => !prev.has(k)).length > 1) next.add(key);
      return next;
    });
  return { hidden, toggle };
}

export function Swatch({ color, dashed, off }: { color: string; dashed?: boolean; off?: boolean }) {
  return dashed ? (
    <span className="w-3.5 shrink-0 border-t-2 border-dashed" style={{ borderColor: color, opacity: off ? 0.5 : 1 }} />
  ) : (
    <span
      className="h-2.5 w-2.5 shrink-0 rounded-sm"
      style={{ background: off ? "transparent" : color, border: `1.5px solid ${color}` }}
    />
  );
}

/** Légende cliquable : chaque entrée masque ou réaffiche sa série. */
export function LegendToggle({
  items,
  hidden,
  onToggle,
}: {
  items: LegendItem[];
  hidden: ReadonlySet<string>;
  onToggle: (key: string) => void;
}) {
  const shown = items.filter((i) => !hidden.has(i.key)).length;
  return (
    <div role="group" aria-label="Éléments affichés" className="flex flex-wrap items-center gap-1 px-2 pt-1 pb-1">
      {items.map((i) => {
        const off = hidden.has(i.key);
        const locked = !off && shown === 1;
        return (
          <button
            key={i.key}
            type="button"
            aria-pressed={!off}
            disabled={locked}
            onClick={() => onToggle(i.key)}
            title={
              locked
                ? "Au moins un élément doit rester affiché"
                : [i.hint, `${off ? "Afficher" : "Masquer"} « ${i.label} »`].filter(Boolean).join("\n")
            }
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] transition-colors enabled:cursor-pointer enabled:hover:bg-surface-2",
              off ? "text-ink-3 line-through" : "text-ink-2",
            )}
          >
            <Swatch color={i.color} dashed={i.dashed} off={off} />
            {i.label}
            {i.hint && <Info size={13} aria-hidden className="text-ink-3" />}
          </button>
        );
      })}
    </div>
  );
}
