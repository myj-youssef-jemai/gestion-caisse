import { cn } from "@/lib/utils";

/** Boutons exclusifs (un seul actif, ou aucun si `value` est null). */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: readonly { key: K; label: string }[];
  value: K | null;
  onChange: (key: K) => void;
  label: string;
  className?: string;
}) {
  return (
    // Sur petit écran, le texte rétrécit avec la largeur (11 → 13 px) pour que tout tienne dès 320 px ;
    // en dernier recours (écrans pliables très étroits), la rangée défile au lieu de déborder.
    <div
      role="group"
      aria-label={label}
      className={cn("inline-flex scrollbar-none overflow-x-auto rounded-lg bg-surface-2 p-0.5", className)}
    >
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            "flex-1 shrink-0 rounded-md px-1.5 py-1.5 text-[clamp(11px,3.4vw,13px)] font-medium whitespace-nowrap transition-colors sm:px-2.5 sm:text-[13px]",
            value === o.key ? "bg-surface text-ink shadow-soft" : "text-ink-3 hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
