import { Input } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/**
 * Deux dates « du → au ». Sous 360 px de large, elles passent l'une sous l'autre plutôt que d'être tronquées.
 */
export function DateRangeInputs({
  from,
  to,
  onFrom,
  onTo,
  className,
}: {
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  className?: string;
}) {
  const input = "min-w-0 flex-1 sm:w-auto sm:flex-none";
  return (
    <div className={cn("flex items-center gap-2 max-[359px]:flex-col max-[359px]:items-stretch", className)}>
      <Input
        type="date"
        value={from}
        max={to || undefined}
        onChange={(e) => onFrom(e.target.value)}
        className={input}
        aria-label="Du"
      />
      <span className="text-ink-3 max-[359px]:hidden" aria-hidden>
        →
      </span>
      <Input
        type="date"
        value={to}
        min={from || undefined}
        onChange={(e) => onTo(e.target.value)}
        className={input}
        aria-label="Au"
      />
    </div>
  );
}
