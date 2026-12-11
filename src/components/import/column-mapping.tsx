"use client";

import { ArrowLeft, Columns3, Pencil } from "lucide-react";
import { Fragment } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import type { ColumnMapping, MappingInfo, SourceColumn } from "@/lib/import";
import { cn } from "@/lib/utils";

/** Intitulé et exemples d'une colonne, selon que la 1re ligne est un en-tête ou déjà une donnée. */
function describe(col: SourceColumn, hasHeader: boolean) {
  if (hasHeader) return { title: col.header || `Colonne ${col.letter}`, samples: col.samples };
  return { title: `Colonne ${col.letter}`, samples: [col.header, ...col.samples].filter(Boolean).slice(0, 3) };
}

/** Problèmes de la correspondance, par champ : colonne obligatoire manquante ou utilisée deux fois. */
export function checkMapping(info: MappingInfo, m: ColumnMapping): Record<string, string> {
  const problems: Record<string, string> = {};
  const owner = new Map<number, string>();
  for (const f of info.fields) {
    const col = m.columns[f.key];
    if (col == null) {
      if (f.required) problems[f.key] = "Choisissez une colonne.";
      continue;
    }
    const other = owner.get(col);
    if (other) problems[f.key] = `Colonne déjà utilisée pour « ${other} ».`;
    else owner.set(col, f.label);
  }
  return problems;
}

export function MappingForm({
  info,
  draft,
  onChange,
  problems,
  autoFailed,
  onBack,
}: {
  info: MappingInfo;
  draft: ColumnMapping;
  onChange: (m: ColumnMapping) => void;
  problems: Record<string, string>;
  autoFailed: boolean;
  onBack?: () => void;
}) {
  const hasDate = info.fields.some((f) => f.kind === "date");
  const setColumn = (key: string, value: string) =>
    onChange({ ...draft, columns: { ...draft.columns, [key]: value === "" ? null : Number(value) } });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2/40 px-4 py-3 text-sm text-ink-2">
        <Columns3 size={16} className="mt-0.5 shrink-0 text-ink-3" />
        <p>
          {autoFailed ? (
            <>
              <span className="font-medium text-ink">Les colonnes de ce fichier ne suivent pas le modèle.</span>{" "}
              Indiquez quelle colonne contient chaque information. Les propositions pré-remplies sont à vérifier.
            </>
          ) : (
            "Vérifiez ou modifiez la colonne utilisée pour chaque information."
          )}{" "}
          Cette correspondance sera retenue pour vos prochains imports.
        </p>
      </div>

      <div className="flex flex-col divide-y divide-line rounded-xl border border-line">
        {info.fields.map((f) => {
          const col = draft.columns[f.key];
          const selected = col != null ? info.source[col] : undefined;
          const samples = selected ? describe(selected, draft.hasHeader).samples : [];
          const id = `map-${f.key}`;
          return (
            <div
              key={f.key}
              className="grid gap-2 px-4 py-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-start sm:gap-4"
            >
              <label htmlFor={id} className="pt-1.5">
                <span className="text-[13px] font-medium text-ink">
                  {f.label}
                  {f.required && <span className="text-negative"> *</span>}
                </span>
                {f.hint && <span className="block text-xs text-ink-3">{f.hint}</span>}
              </label>
              <div className="flex min-w-0 flex-col gap-1">
                <Select
                  id={id}
                  value={col == null ? "" : String(col)}
                  onChange={(e) => setColumn(f.key, e.target.value)}
                  aria-invalid={problems[f.key] ? true : undefined}
                  className={cn(problems[f.key] && "border-negative")}
                >
                  <option value="">{f.required ? "— Choisir une colonne —" : "— Ne pas importer —"}</option>
                  {info.source.map((c) => (
                    <option key={c.index} value={c.index}>
                      {c.letter} · {describe(c, draft.hasHeader).title}
                    </option>
                  ))}
                </Select>
                {problems[f.key] ? (
                  <span className="text-xs text-negative">{problems[f.key]}</span>
                ) : samples.length > 0 ? (
                  <span className="truncate text-xs text-ink-3">
                    Ex. : {samples.map((s) => `« ${s} »`).join(" · ")}
                  </span>
                ) : selected ? (
                  <span className="text-xs text-ink-3">Colonne vide</span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <label className="flex cursor-pointer items-center gap-2 text-ink-2">
          <input
            type="checkbox"
            checked={!draft.hasHeader}
            onChange={(e) => onChange({ ...draft, hasHeader: !e.target.checked })}
            className="h-4 w-4 accent-[var(--ink)]"
          />
          La 1re ligne contient déjà des données (pas d&apos;en-têtes)
        </label>
        {hasDate && (
          <label className="flex items-center gap-2 text-ink-2">
            Dates
            <Select
              value={draft.dateOrder}
              onChange={(e) => onChange({ ...draft, dateOrder: e.target.value as ColumnMapping["dateOrder"] })}
              className="w-auto"
            >
              <option value="dmy">Jour/Mois/Année (31/12/2026)</option>
              <option value="mdy">Mois/Jour/Année (12/31/2026)</option>
            </Select>
          </label>
        )}
      </div>

      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 self-start text-sm text-ink-2 hover:text-ink"
        >
          <ArrowLeft size={14} /> Revenir à l&apos;aperçu sans modifier
        </button>
      )}
    </div>
  );
}

export function MappingSummary({ info, onEdit }: { info: MappingInfo; onEdit: () => void }) {
  const { mapping } = info;
  const used = info.fields.filter((f) => mapping.columns[f.key] != null);
  return (
    <div className="rounded-xl border border-line">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2">
        <p className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-ink">
          <Columns3 size={15} className="shrink-0 text-ink-3" />
          <span className="truncate sm:hidden">Colonnes</span>
          <span className="hidden truncate sm:inline">Correspondance des colonnes</span>
        </p>
        <Button size="sm" onClick={onEdit} className="shrink-0">
          <Pencil size={14} /> Modifier
        </Button>
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 px-4 py-3 text-[13px]">
        {used.map((f) => {
          const col = info.source[mapping.columns[f.key]!];
          return (
            <Fragment key={f.key}>
              <dt className="text-ink-3">{f.label}</dt>
              <dd className="flex min-w-0 items-center gap-1.5 font-medium text-ink">
                <ArrowLeft size={13} className="shrink-0 text-ink-3" />
                <span className="truncate">{col ? describe(col, mapping.hasHeader).title : "?"}</span>
              </dd>
            </Fragment>
          );
        })}
      </dl>
    </div>
  );
}
