"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateRangeInputs } from "@/components/date-range";
import { Segmented } from "@/components/ui/segmented";
import { PERIOD_PRESETS } from "@/lib/periods";
import { useUrlUpdate } from "@/lib/use-url-update";
import { cn } from "@/lib/utils";

/**
 * Période des statistiques : dates + « Appliquer » à gauche (suivies de `children`, ex. le filtre catégorie),
 * raccourcis Aujourd'hui / Semaine / Mois / Année à droite. À remonter (`key`) quand la période change.
 */
export function PeriodSelector({
  current,
  from,
  to,
  children,
}: {
  current: string;
  from: string;
  to: string;
  children?: React.ReactNode;
}) {
  const { params, navigate, pending } = useUrlUpdate();
  const [draft, setDraft] = useState({ from, to });
  const valid = !!draft.from && !!draft.to && draft.from <= draft.to;

  const go = (period: Record<string, string>) => {
    const p = params();
    ["period", "from", "to"].forEach((k) => p.delete(k));
    Object.entries(period).forEach(([k, v]) => p.set(k, v));
    navigate(p);
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 transition-opacity",
        pending && "opacity-60",
      )}
    >
      <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
        <form
          className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) go({ period: "custom", ...draft });
          }}
        >
          {/* Sur mobile, les deux dates occupent toute la ligne et « Appliquer » passe dessous. */}
          <DateRangeInputs
            from={draft.from}
            to={draft.to}
            onFrom={(v) => setDraft((d) => ({ ...d, from: v }))}
            onTo={(v) => setDraft((d) => ({ ...d, to: v }))}
            className="w-full min-w-0 sm:w-auto"
          />
          <Button type="submit" variant="primary" disabled={!valid} className="w-full sm:w-auto">
            Appliquer
          </Button>
        </form>
        {children}
      </div>

      <Segmented
        label="Période rapide"
        options={PERIOD_PRESETS}
        value={current === "custom" ? null : (current as (typeof PERIOD_PRESETS)[number]["key"])}
        onChange={(key) => go({ period: key })}
        className="order-first w-full sm:order-none sm:ml-auto sm:w-auto"
      />
    </div>
  );
}
