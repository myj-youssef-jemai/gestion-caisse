"use client";

import { Download, FileSpreadsheet, TriangleAlert } from "lucide-react";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form-error";
import { useToast } from "@/components/ui/toast";
import type { ColumnMapping, ImportPreview, MappingInfo } from "@/lib/import";
import { fileTooLargeMessage, MAX_IMPORT_BYTES, MAX_IMPORT_LABEL } from "@/lib/limits";
import { cn, type ActionResult } from "@/lib/utils";
import { checkMapping, MappingForm, MappingSummary } from "./column-mapping";
import { importMemory } from "./import-memory";
import { unmatchedLines, ValuesPanel } from "./value-mapping";

export type ImportColumn<T> = { header: string; cell: (row: T) => ReactNode; align?: "right" };

type Step = "file" | "mapping" | "preview";

/**
 * Import Excel en plusieurs temps :
 * 1. analyse du fichier ; si ses colonnes ne suivent pas le modèle, 2. correspondance des colonnes ;
 * 3. aperçu + erreurs ligne par ligne, puis confirmation.
 * La taille du fichier est contrôlée ici puis revérifiée côté serveur.
 */
export function ImportDialog<T extends { line: number }>({
  open,
  onClose,
  title,
  columnsHelp,
  templateHref,
  storageKey,
  preview,
  commit,
  columns,
  summary,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  columnsHelp: string;
  templateHref: string;
  /** Identifiant du module, pour mémoriser les correspondances d'un import à l'autre. */
  storageKey: string;
  preview: (fd: FormData) => Promise<ActionResult<ImportPreview<T>>>;
  commit: (rows: T[]) => Promise<ActionResult<{ count: number }>>;
  columns: ImportColumn<T>[];
  summary?: (rows: T[]) => ReactNode;
}) {
  const [step, setStep] = useState<Step>("file");
  const [file, setFile] = useState<File | null>(null);
  const [data, setData] = useState<ImportPreview<T> | null>(null);
  const [info, setInfo] = useState<MappingInfo | null>(null);
  const [draft, setDraft] = useState<ColumnMapping | null>(null);
  const [autoFailed, setAutoFailed] = useState(false);
  /** Associations de valeurs en cours de saisie (pas encore appliquées). "" = ignorer. */
  const [valueDraft, setValueDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const memory = importMemory(storageKey);

  const reset = () => {
    setStep("file");
    setFile(null);
    setData(null);
    setInfo(null);
    setDraft(null);
    setAutoFailed(false);
    setValueDraft({});
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const close = () => {
    reset();
    onClose();
  };

  const analyse = (f: File, mapping?: ColumnMapping, values: Record<string, string> = {}) => {
    const fd = new FormData();
    fd.set("file", f);
    if (mapping) fd.set("mapping", JSON.stringify(mapping));
    else fd.set("remembered", JSON.stringify(memory.columns()));
    fd.set("values", JSON.stringify({ ...memory.values(), ...values }));
    setError(null);
    startTransition(async () => {
      const res = await preview(fd);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (!res.data) return;
      if (res.data.mapping) setInfo(res.data.mapping);
      if (res.data.needsMapping && res.data.mapping) {
        setDraft(res.data.mapping.mapping);
        setAutoFailed(true);
        setStep("mapping");
      } else {
        setData(res.data);
        setValueDraft(Object.fromEntries((res.data.values?.unmatched ?? []).map((u) => [u.key, u.suggestion ?? ""])));
        setStep("preview");
      }
    });
  };

  const onFile = (f: File | undefined) => {
    if (!f) return;
    reset();
    setFile(f);
    if (f.size > MAX_IMPORT_BYTES) return setError(fileTooLargeMessage(f.size));
    analyse(f);
  };

  const editMapping = () => {
    if (!info) return;
    setDraft(info.mapping);
    setAutoFailed(false);
    setError(null);
    setStep("mapping");
  };

  const mappingProblems = info && draft ? checkMapping(info, draft) : {};
  const mappingValid = Object.keys(mappingProblems).length === 0;

  const applyMapping = () => {
    if (!file || !draft || !mappingValid) return;
    analyse(file, draft, data?.values?.applied);
  };

  // Associations choisies mais pas encore appliquées : bloquent l'import pour éviter de perdre ces lignes.
  const pendingValues = Object.fromEntries(Object.entries(valueDraft).filter(([, v]) => v));
  const hasPendingValues = Object.keys(pendingValues).length > 0;
  const applyValues = () => {
    if (!file || !info || !hasPendingValues) return;
    analyse(file, info.mapping, { ...data?.values?.applied, ...pendingValues });
  };

  const confirm = () => {
    if (!data?.rows.length || hasPendingValues) return;
    startTransition(async () => {
      const res = await commit(data.rows);
      if (res.ok) {
        memory.remember(info, data.values?.applied);
        toast(res.message ?? "Import terminé.");
        close();
      } else setError(res.error);
    });
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      description={`Fichier Excel (.xlsx) ou CSV, ${MAX_IMPORT_LABEL} maximum. Vérifiez l'aperçu avant de confirmer.`}
      size="lg"
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
          <a href={templateHref} download className={buttonClass("secondary", "md", "sm:mr-auto")}>
            <Download size={16} /> Télécharger le modèle
          </a>
          <div className="flex gap-2">
            <Button onClick={close} className="flex-1 sm:flex-none">
              Annuler
            </Button>
            {step === "mapping" ? (
              <Button
                variant="primary"
                onClick={applyMapping}
                disabled={pending || !mappingValid}
                className="flex-1 sm:flex-none"
              >
                {pending ? "Analyse…" : "Appliquer"}
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={confirm}
                disabled={pending || !data?.rows.length || hasPendingValues}
                className="flex-1 sm:flex-none"
              >
                {pending && data ? "Import…" : data?.rows.length ? `Importer ${data.rows.length} ligne(s)` : "Importer"}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <label
          className={cn(
            "flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface-2/40 text-center transition-colors hover:bg-surface-2",
            file ? "flex-row px-4 py-3" : "flex-col px-6 py-8",
          )}
        >
          <FileSpreadsheet size={file ? 18 : 22} className="shrink-0 text-ink-3" />
          <span className="min-w-0 truncate text-sm font-medium text-ink">{file?.name ?? "Choisir un fichier"}</span>
          {file ? (
            <span className="shrink-0 text-xs text-ink-3 underline underline-offset-4">Changer</span>
          ) : (
            <span className="text-xs text-ink-3">{columnsHelp}</span>
          )}
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>

        {pending && step === "file" && <p className="text-sm text-ink-3">Analyse du fichier…</p>}
        <FormError>{error}</FormError>

        {step === "mapping" && info && draft && (
          <MappingForm
            info={info}
            draft={draft}
            onChange={setDraft}
            problems={mappingProblems}
            autoFailed={autoFailed}
            onBack={autoFailed || !data ? undefined : () => setStep("preview")}
          />
        )}

        {step === "preview" && data && (
          <>
            {info && <MappingSummary info={info} onEdit={editMapping} />}

            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
              <ImportStat label="Lignes valides" value={data.rows.length} />
              {data.errors.length > 0 && <ImportStat label="Lignes ignorées" value={data.errors.length} />}
              {unmatchedLines(data.values) > 0 && <ImportStat label="À associer" value={unmatchedLines(data.values)} />}
              {summary?.(data.rows)}
            </div>

            {data.values && data.values.unmatched.length > 0 && (
              <ValuesPanel
                info={data.values}
                draft={valueDraft}
                onChange={(key, value) => setValueDraft((d) => ({ ...d, [key]: value }))}
                onApply={applyValues}
                pendingCount={Object.keys(pendingValues).length}
                busy={pending}
              />
            )}

            {data.rows.length === 0 && data.errors.length === 0 && unmatchedLines(data.values) === 0 && (
              <p className="text-sm text-ink-3">Aucune ligne à importer dans ce fichier.</p>
            )}

            {data.errors.length > 0 && (
              <div className="rounded-xl bg-warning-bg px-4 py-3 text-sm text-warning-ink">
                <p className="flex items-center gap-2 font-medium">
                  <TriangleAlert size={15} /> Ces lignes ne seront pas importées
                </p>
                <ul className="mt-1.5 max-h-28 overflow-y-auto text-xs">
                  {data.errors.slice(0, 100).map((e, i) => (
                    <li key={i}>
                      Ligne {e.line} : {e.message}
                    </li>
                  ))}
                </ul>
                {data.rows.length === 0 && info && (
                  <p className="mt-2 text-xs">
                    Aucune ligne valide : vérifiez la{" "}
                    <button type="button" onClick={editMapping} className="font-medium underline underline-offset-4">
                      correspondance des colonnes
                    </button>
                    .
                  </p>
                )}
              </div>
            )}

            {data.rows.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-line">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-2/50 text-left text-xs text-ink-3">
                      <th className="px-3 py-2 font-medium">Ligne</th>
                      {columns.map((c) => (
                        <th
                          key={c.header}
                          className={`px-3 py-2 font-medium ${c.align === "right" ? "text-right" : ""}`}
                        >
                          {c.header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.slice(0, 8).map((r) => (
                      <tr key={r.line} className="border-b border-line/60 last:border-0">
                        <td className="tabular px-3 py-1.5 text-ink-3">{r.line}</td>
                        {columns.map((c) => (
                          <td
                            key={c.header}
                            className={`px-3 py-1.5 ${c.align === "right" ? "tabular text-right" : ""}`}
                          >
                            {c.cell(r)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.rows.length > 8 && (
                  <p className="border-t border-line px-3 py-2 text-xs text-ink-3">
                    … et {data.rows.length - 8} autre(s) ligne(s)
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

/** Chiffre clé de l'aperçu (lignes valides, total…). */
export function ImportStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl border border-line px-4 py-2.5">
      <p className="text-xs text-ink-3">{label}</p>
      <p className="tabular font-semibold">{value}</p>
    </div>
  );
}
