"use client";

import { Download, Plus, TrendingUp, Upload } from "lucide-react";
import { useState, useTransition } from "react";
import { ImportDialog, ImportStat } from "@/components/import/import-dialog";
import { ListFilters } from "@/components/list-filters";
import { ListTotal } from "@/components/list-total";
import { Pagination } from "@/components/pagination";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { RowActions } from "@/components/ui/row-actions";
import { useToast } from "@/components/ui/toast";
import type { Revenue } from "@/db/schema";
import { today } from "@/lib/dates";
import { formatDate, formatMoney } from "@/lib/format";
import { commitRevenueImport, deleteRevenue, previewRevenueImport, type RevenueImportRow } from "./actions";
import { RevenueForm } from "./revenue-form";

type Props = {
  rows: Revenue[];
  total: { count: number; amount: number };
  page: number;
  pageCount: number;
  /** Période réellement appliquée (aujourd'hui par défaut ; vide = tout l'historique). */
  range: { from: string; to: string };
};

export function RevenuesView({ rows, total, page, pageCount, range }: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Revenue | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Revenue | null>(null);
  const [deleting, startDelete] = useTransition();
  const toast = useToast();

  const exportParams = new URLSearchParams();
  if (range.from) exportParams.set("from", range.from);
  if (range.to) exportParams.set("to", range.to);
  const hasFilters = exportParams.size > 0;
  const isToday = range.from === today() && range.to === range.from;

  const openForm = (row: Revenue | null) => {
    setEditing(row);
    setFormOpen(true);
  };

  const confirmDelete = () =>
    toDelete &&
    startDelete(async () => {
      const res = await deleteRevenue(toDelete.id);
      if (res.ok) toast(res.message ?? "Supprimé.");
      else toast(res.error, "error");
      setToDelete(null);
    });

  return (
    <>
      <PageHeader
        title="Revenus"
        description="Entrées d'argent TTC"
        actions={
          <>
            <Button onClick={() => setImportOpen(true)}>
              <Upload size={16} /> Importer
            </Button>
            <a
              href={`/api/revenues/export?${exportParams.toString()}`}
              className={buttonClass("secondary")}
              title={hasFilters ? "Exporte la période filtrée" : "Exporte tous les revenus"}
            >
              <Download size={16} /> Exporter
            </a>
            <Button
              variant="primary"
              size="icon-md"
              aria-label="Nouveau revenu"
              title="Nouveau revenu"
              onClick={() => openForm(null)}
            >
              <Plus size={18} />
            </Button>
          </>
        }
      />

      <Card>
        <ListFilters from={range.from} to={range.to} />
        <ListTotal amountMillis={total.amount} filtered={hasFilters} />

        {rows.length === 0 ? (
          <EmptyState
            icon={<TrendingUp size={20} />}
            title={
              isToday ? "Aucun revenu aujourd'hui" : hasFilters ? "Aucun revenu sur cette période" : "Aucun revenu"
            }
          >
            {isToday
              ? "Ajoutez un revenu avec le bouton +, ou choisissez « Tout » pour voir les jours précédents."
              : hasFilters
                ? "Modifiez la période, ou choisissez « Tout »."
                : "Ajoutez votre premier revenu ou importez un fichier Excel."}
          </EmptyState>
        ) : (
          <>
            <ul className="border-t border-line md:hidden">
              {rows.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-2 border-b border-line/70 py-2.5 pr-1 pl-3 last:border-0 min-[360px]:gap-3 min-[360px]:pr-2 min-[360px]:pl-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="tabular text-sm font-medium text-ink">{formatDate(r.date)}</p>
                    {r.note && <p className="truncate text-xs text-ink-3">{r.note}</p>}
                  </div>
                  <p className="tabular text-sm font-semibold whitespace-nowrap text-ink">
                    {formatMoney(r.amountMillis)}
                  </p>
                  <RowActions onEdit={() => openForm(r)} onDelete={() => setToDelete(r)} />
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-y border-line text-left text-xs text-ink-3">
                    <th className="w-44 px-5 py-2.5 font-medium">Date</th>
                    <th className="w-44 px-3 py-2.5 text-right font-medium">Montant TTC</th>
                    <th className="py-2.5 pr-3 pl-10 font-medium">Note</th>
                    <th className="w-24 px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="group border-b border-line/70 last:border-0 hover:bg-surface-2/50">
                      <td className="tabular px-5 py-3 whitespace-nowrap text-ink-2">{formatDate(r.date)}</td>
                      <td className="tabular px-3 py-3 text-right font-medium whitespace-nowrap text-ink">
                        {formatMoney(r.amountMillis)}
                      </td>
                      <td className="max-w-[360px] truncate py-3 pr-3 pl-10 text-ink-2" title={r.note ?? undefined}>
                        {r.note || <span className="text-ink-3">—</span>}
                      </td>
                      <td className="px-5 py-3">
                        <RowActions
                          onEdit={() => openForm(r)}
                          onDelete={() => setToDelete(r)}
                          className="opacity-60 transition-opacity group-hover:opacity-100"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <Pagination page={page} pageCount={pageCount} total={total.count}>
          {total.count} revenu{total.count > 1 ? "s" : ""}
        </Pagination>
      </Card>

      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Modifier le revenu" : "Nouveau revenu"}
      >
        <RevenueForm editing={editing} onClose={() => setFormOpen(false)} />
      </Dialog>

      <ImportDialog<RevenueImportRow>
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des revenus"
        columnsHelp="Colonnes : Date, Montant TTC (3 décimales), Note (facultatif)"
        templateHref="/api/revenues/template"
        storageKey="revenues"
        preview={previewRevenueImport}
        commit={commitRevenueImport}
        columns={[
          { header: "Date", cell: (r) => formatDate(r.date) },
          { header: "Montant TTC", cell: (r) => formatMoney(r.amountMillis), align: "right" },
          { header: "Note", cell: (r) => <span className="text-ink-2">{r.note ?? "—"}</span> },
        ]}
        summary={(rows) => (
          <ImportStat label="Total TTC" value={formatMoney(rows.reduce((s, r) => s + r.amountMillis, 0))} />
        )}
      />

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        pending={deleting}
        title="Supprimer ce revenu ?"
        description={
          toDelete &&
          `Du ${formatDate(toDelete.date)} — ${formatMoney(toDelete.amountMillis)}. Cette action est définitive.`
        }
      />
    </>
  );
}
