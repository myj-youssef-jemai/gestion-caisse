"use client";

import { Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import type { ValueMappingInfo } from "@/lib/import";

/** Nombre de lignes en attente d'association. */
export const unmatchedLines = (v?: ValueMappingInfo) => v?.unmatched.reduce((s, u) => s + u.count, 0) ?? 0;

/**
 * Association des valeurs non reconnues (ex. catégorie inconnue ou inactive) à une valeur existante,
 * à créer ou à réactiver. Les lignes concernées restent en attente tant que rien n'est appliqué.
 */
export function ValuesPanel({
  info,
  draft,
  onChange,
  onApply,
  pendingCount,
  busy,
}: {
  info: ValueMappingInfo;
  draft: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onApply: () => void;
  pendingCount: number;
  busy: boolean;
}) {
  const lines = unmatchedLines(info);
  const label = info.label.toLowerCase();
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line px-4 py-3">
      <div className="flex items-start gap-2.5 text-sm text-ink-2">
        <Link2 size={16} className="mt-0.5 shrink-0 text-ink-3" />
        <p>
          <span className="font-medium text-ink">
            {lines} ligne{lines > 1 ? "s" : ""} avec une {label} inconnue ou inactive.
          </span>{" "}
          Associez chaque valeur à une {label} existante (ou créez-la depuis la liste), ou laissez « Ignorer » : ces
          lignes ne seront pas importées. Les associations seront retenues pour vos prochains imports.
        </p>
      </div>

      <ul className="flex flex-col divide-y divide-line">
        {info.unmatched.map((u) => (
          <li
            key={u.key}
            className="grid gap-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,15rem)] sm:items-center sm:gap-4"
          >
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-ink" title={u.raw}>
                « {u.raw} »
              </p>
              <p className="text-xs text-ink-3">
                {u.count} ligne{u.count > 1 ? "s" : ""} ·{" "}
                {u.reason === "inactive" ? `${label} inactive` : `${label} inconnue`}
                {u.suggestion && draft[u.key] === u.suggestion && " · suggestion"}
              </p>
            </div>
            <Combobox
              options={[...(u.actions ?? []), ...info.options]}
              value={draft[u.key] ?? ""}
              onChange={(v) => onChange(u.key, v)}
              allowClear
              clearLabel="Ignorer ces lignes"
              placeholder="Rechercher…"
            />
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {pendingCount > 0 && (
          <span className="text-xs text-ink-3">Appliquez les associations avant d&apos;importer.</span>
        )}
        <Button onClick={onApply} disabled={busy || pendingCount === 0}>
          {busy ? "Analyse…" : `Appliquer ${pendingCount || ""} association${pendingCount > 1 ? "s" : ""}`}
        </Button>
      </div>
    </div>
  );
}
