"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateRangeInputs } from "@/components/date-range";
import { Combobox, type ComboOption } from "@/components/ui/combobox";
import { Segmented } from "@/components/ui/segmented";
import { PERIOD_PRESETS, presetRange, type PresetKey } from "@/lib/periods";
import { useUrlUpdate } from "@/lib/use-url-update";
import { cn } from "@/lib/utils";

const LIST_PRESETS = [...PERIOD_PRESETS, { key: "all", label: "Tout" }] as const;
type ListPreset = PresetKey | "all";

/**
 * Filtres synchronisés avec l'URL : période et catégorie (si `categories` est fourni) à gauche,
 * raccourcis Aujourd'hui / Semaine / Mois / Année / Tout à droite.
 *
 * `from` / `to` sont la période réellement appliquée par le serveur : sans période dans l'adresse,
 * la liste s'ouvre sur aujourd'hui. Toute modification écrit donc la période explicitement
 * (vide = tout l'historique) pour ne pas retomber sur ce réglage par défaut.
 */
export function ListFilters({ categories, from, to }: { categories?: ComboOption[]; from: string; to: string }) {
  const { params, navigate, pending, searchParams: sp } = useUrlUpdate();

  const update = (patch: Record<string, string>) => {
    const p = params();
    // Période effective (aujourd'hui par défaut) écrite explicitement, sauf si une autre vient d'être demandée.
    if (!p.has("from")) p.set("from", from);
    if (!p.has("to")) p.set("to", to);
    for (const [k, v] of Object.entries(patch)) {
      if (v || k === "from" || k === "to") p.set(k, v);
      else p.delete(k);
    }
    p.delete("page");
    navigate(p);
  };

  const hasFilters = Boolean(from || to || sp.get("category"));
  const activePreset: ListPreset | null =
    !from && !to
      ? "all"
      : (PERIOD_PRESETS.find((p) => {
          const r = presetRange(p.key);
          return r.from === from && r.to === to;
        })?.key ?? null);

  // ↺ : à côté du filtre catégorie. Sans catégorie (Revenus), il équivaut à « Tout » : inutile sur mobile,
  // où il prendrait la place des dates.
  const reset = hasFilters && (
    <Button
      variant="ghost"
      size="icon-md"
      aria-label="Tout afficher"
      title="Tout afficher (retirer la période et la catégorie)"
      onClick={() => update({ from: "", to: "", category: "" })}
      className="shrink-0"
    >
      <RotateCcw size={15} />
    </Button>
  );

  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-5 py-4 transition-opacity",
        pending && "opacity-60",
      )}
    >
      <div className="flex w-full flex-wrap items-end gap-3 sm:w-auto">
        <div className="flex w-full flex-col gap-1.5 sm:w-auto">
          <span className="text-xs font-medium text-ink-3">Période</span>
          <div className="flex items-center gap-2">
            <DateRangeInputs
              from={from}
              to={to}
              onFrom={(v) => update({ from: v })}
              onTo={(v) => update({ to: v })}
              className="min-w-0 flex-1 sm:flex-none"
            />
            {!categories && reset && <div className="hidden sm:block">{reset}</div>}
          </div>
        </div>
        {categories && (
          <div className="flex w-full flex-col gap-1.5 sm:w-auto">
            <span className="text-xs font-medium text-ink-3">Catégorie</span>
            <div className="flex items-center gap-2">
              <Combobox
                className="min-w-0 flex-1 sm:w-56 sm:flex-none"
                options={categories}
                value={sp.get("category") ?? ""}
                onChange={(v) => update({ category: v })}
                allowClear
                clearLabel="Toutes les catégories"
                placeholder="Rechercher une catégorie…"
              />
              {reset}
            </div>
          </div>
        )}
      </div>

      <Segmented
        label="Période rapide"
        options={LIST_PRESETS}
        value={activePreset}
        onChange={(key) => update(key === "all" ? { from: "", to: "" } : presetRange(key))}
        className="order-first w-full sm:order-none sm:ml-auto sm:w-auto"
      />
    </div>
  );
}
