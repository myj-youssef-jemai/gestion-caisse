"use client";

import { ArrowLeftRight, Download, Plus, Upload } from "lucide-react";
import { useSearchParams } from "next/navigation";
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
import { today } from "@/lib/dates";
import { formatDate, formatMoney } from "@/lib/format";
import type { TxRow } from "@/lib/queries";
import type { TxImportRow } from "@/lib/transaction-import";
import { commitTransactionImport, deleteTransaction, previewTransactionImport } from "./actions";
import { TransactionForm, type CategoryOption } from "./transaction-form";

type Props = {
  rows: TxRow[];
  total: { count: number; amount: number };
  page: number;
  pageCount: number;
  /** Période réellement appliquée (aujourd'hui par défaut ; vide = tout l'historique). */
  range: { from: string; to: string };
  categories: CategoryOption[];
};

const Dot = ({ color }: { color: string }) => (
  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
);

export function TransactionsView({ rows, total, page, pageCount, range, categories }: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TxRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [toDelete, setToDelete] = useState<TxRow | null>(null);
  const [deleting, startDelete] = useTransition();
  const toast = useToast();
  const category = useSearchParams().get("category");

  const exportParams = new URLSearchParams();
  if (range.from) exportParams.set("from", range.from);
  if (range.to) exportParams.set("to", range.to);
  if (category) exportParams.set("category", category);
  const hasFilters = exportParams.size > 0;
  const isToday = range.from === today() && range.to === range.from;

  const filterOptions = categories.map((c) => ({
    value: String(c.id),
    label: c.name,
    color: c.color,
    hint: c.isActive ? undefined : "inactive",
  }));

  const openForm = (row: TxRow | null) => {
    setEditing(row);
    setFormOpen(true);
  };

  const confirmDelete = () =>
    toDelete &&
    startDelete(async () => {
      const res = await deleteTransaction(toDelete.id);
      if (res.ok) toast(res.message ?? "Supprimée.");
      else toast(res.error, "error");
      setToDelete(null);
    });

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Dépenses TTC par catégorie"
        actions={
          <>
            <Button onClick={() => setImportOpen(true)}>
              <Upload size={16} /> Importer
            </Button>
            <a
              href={`/api/transactions/export?${exportParams.toString()}`}
              className={buttonClass("secondary")}
              title={hasFilters ? "Exporte la période et la catégorie filtrées" : "Exporte toutes les transactions"}
            >
              <Download size={16} /> Exporter
            </a>
            <Button
              variant="primary"
              size="icon-md"
              aria-label="Nouvelle transaction"
              title="Nouvelle transaction"
              onClick={() => openForm(null)}
            >
              <Plus size={18} />
            </Button>
          </>
        }
      />

      <Card>
        <ListFilters categories={filterOptions} from={range.from} to={range.to} />
        <ListTotal amountMillis={total.amount} filtered={hasFilters} />

        {rows.length === 0 ? (
          <EmptyState
            icon={<ArrowLeftRight size={20} />}
            title={
              isToday && !category
                ? "Aucune transaction aujourd'hui"
                : hasFilters
                  ? "Aucune transaction sur ces critères"
                  : "Aucune transaction"
            }
          >
            {isToday
              ? "Ajoutez une dépense avec le bouton +, ou choisissez « Tout » pour voir les jours précédents."
              : hasFilters
                ? "Modifiez la période, ou choisissez « Tout »."
                : "Ajoutez votre première dépense ou importez un fichier Excel."}
          </EmptyState>
        ) : (
          <>
            <ul className="border-t border-line md:hidden">
              {rows.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-2 border-b border-line/70 py-2.5 pr-1 pl-3 last:border-0 min-[360px]:gap-3 min-[360px]:pr-2 min-[360px]:pl-4"
                >
                  <Dot color={r.categoryColor} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {r.categoryName}
                      {!r.categoryActive && <span className="ml-1.5 text-xs font-normal text-ink-3">(inactive)</span>}
                    </p>
                    <p className="tabular text-xs text-ink-3">{formatDate(r.date)}</p>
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
                    <th className="px-3 py-2.5 font-medium">Catégorie</th>
                    <th className="w-48 px-3 py-2.5 text-right font-medium">Montant TTC</th>
                    <th className="w-24 px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="group border-b border-line/70 last:border-0 hover:bg-surface-2/50">
                      <td className="tabular px-5 py-3 whitespace-nowrap text-ink-2">{formatDate(r.date)}</td>
                      <td className="px-3 py-3">
                        <span className="flex items-center gap-2.5">
                          <Dot color={r.categoryColor} />
                          <span className="text-ink">{r.categoryName}</span>
                          {!r.categoryActive && <span className="text-xs text-ink-3">(inactive)</span>}
                        </span>
                      </td>
                      <td className="tabular px-3 py-3 text-right font-medium whitespace-nowrap text-ink">
                        {formatMoney(r.amountMillis)}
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
          {total.count} transaction{total.count > 1 ? "s" : ""}
        </Pagination>
      </Card>

      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Modifier la transaction" : "Nouvelle transaction"}
      >
        <TransactionForm editing={editing} categories={categories} onClose={() => setFormOpen(false)} />
      </Dialog>

      <ImportDialog<TxImportRow>
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des transactions"
        columnsHelp="Colonnes : Date, Catégorie (nom ou ID d'une catégorie active), Montant TTC (3 décimales)"
        templateHref="/api/transactions/template"
        storageKey="transactions"
        preview={previewTransactionImport}
        commit={commitTransactionImport}
        columns={[
          { header: "Date", cell: (r) => formatDate(r.date) },
          {
            header: "Catégorie",
            cell: (r) => (
              <span className="flex items-center gap-2">
                <Dot color={r.categoryColor} />
                {r.categoryName}
                {(r.newCategory || r.reactivate) && (
                  <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-3">
                    {r.newCategory ? "nouvelle" : "réactivée"}
                  </span>
                )}
              </span>
            ),
          },
          { header: "Montant TTC", cell: (r) => formatMoney(r.amountMillis), align: "right" },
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
        title="Supprimer cette transaction ?"
        description={
          toDelete &&
          `Du ${formatDate(toDelete.date)} — ${toDelete.categoryName} — ${formatMoney(toDelete.amountMillis)}. Cette action est définitive.`
        }
      />
    </>
  );
}
