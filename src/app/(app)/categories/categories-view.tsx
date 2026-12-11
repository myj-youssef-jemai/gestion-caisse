"use client";

import { Download, Plus, Search, Tags, Upload } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { ImportDialog } from "@/components/import/import-dialog";
import { PagerBar } from "@/components/pagination";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { RowActions } from "@/components/ui/row-actions";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { DEFAULT_PAGE_SIZE } from "@/lib/paging";
import type { CategoryWithStats } from "@/lib/queries";
import { cn } from "@/lib/utils";
import {
  commitCategoryImport,
  deleteCategory,
  previewCategoryImport,
  setCategoryActive,
  type CategoryImportRow,
} from "./actions";
import { CategoryForm } from "./category-form";

type Row = CategoryWithStats;
type StatusFilter = "all" | "active" | "inactive";

export function CategoriesView({ rows }: { rows: Row[] }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [editing, setEditing] = useState<Row | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Row | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleting, startDelete] = useTransition();
  const [, startTransition] = useTransition();
  const toast = useToast();

  const visible = useMemo(() => {
    const k = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (status === "all" || (status === "active" ? r.isActive : !r.isActive)) &&
        (!k || r.name.toLowerCase().includes(k)),
    );
  }, [rows, q, status]);

  const pageCount = Math.max(1, Math.ceil(visible.length / size));
  const currentPage = Math.min(page, pageCount);
  const pageRows = visible.slice((currentPage - 1) * size, currentPage * size);

  const counts = {
    all: rows.length,
    active: rows.filter((r) => r.isActive).length,
    inactive: rows.filter((r) => !r.isActive).length,
  };

  const openForm = (row: Row | null) => {
    setEditing(row);
    setFormOpen(true);
  };

  const toggle = (r: Row, v: boolean) => {
    setBusyId(r.id);
    startTransition(async () => {
      const res = await setCategoryActive(r.id, v);
      setBusyId(null);
      if (res.ok) toast(res.message ?? "OK");
      else toast(res.error, "error");
    });
  };

  const confirmDelete = () =>
    toDelete &&
    startDelete(async () => {
      const res = await deleteCategory(toDelete.id);
      // Fenêtre fermée même en cas d'erreur (catégorie déjà supprimée ou utilisée entre-temps) :
      // la liste est rafraîchie, la redemande donnerait la même erreur.
      if (res.ok) toast(res.message ?? "Supprimée.");
      else toast(res.error, "error");
      setToDelete(null);
    });

  return (
    <>
      <PageHeader
        title="Catégories"
        description="Catégories de dépenses. Seules les catégories actives sont proposées lors de la saisie."
        actions={
          <>
            <Button onClick={() => setImportOpen(true)}>
              <Upload size={16} /> Importer
            </Button>
            <a href="/api/categories/export" className={buttonClass("secondary")}>
              <Download size={16} /> Exporter
            </a>
            <Button
              variant="primary"
              size="icon-md"
              aria-label="Nouvelle catégorie"
              title="Nouvelle catégorie"
              onClick={() => openForm(null)}
            >
              <Plus size={18} />
            </Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-3 px-5 py-4">
          <div className="relative min-w-[220px] flex-1">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Rechercher une catégorie…"
              className="pl-9"
            />
          </div>
          <div className="inline-flex w-full scrollbar-none overflow-x-auto rounded-lg bg-surface-2 p-0.5 sm:w-auto">
            {(
              [
                ["all", "Toutes"],
                ["active", "Actives"],
                ["inactive", "Inactives"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setStatus(k);
                  setPage(1);
                }}
                className={cn(
                  "flex-1 shrink-0 rounded-md px-2 py-1.5 text-[clamp(11px,3.4vw,13px)] font-medium whitespace-nowrap transition-colors sm:px-3 sm:text-[13px]",
                  status === k ? "bg-surface text-ink shadow-soft" : "text-ink-3 hover:text-ink",
                )}
              >
                {label} <span className="tabular text-ink-3">{counts[k]}</span>
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={<Tags size={20} />}
            title={rows.length ? "Aucune catégorie ne correspond" : "Aucune catégorie"}
          >
            {!rows.length && "Créez vos catégories (ex. Matières premières, Transport) ou importez-les depuis Excel."}
          </EmptyState>
        ) : (
          <>
            <ul className="border-t border-line sm:hidden">
              {pageRows.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-2 border-b border-line/70 py-2.5 pr-1 pl-3 last:border-0 min-[360px]:gap-3 min-[360px]:pr-2 min-[360px]:pl-4"
                >
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.color }} />
                  <p
                    className={cn(
                      "min-w-0 flex-1 truncate text-sm font-medium",
                      r.isActive ? "text-ink" : "text-ink-3",
                    )}
                  >
                    {r.name}
                  </p>
                  <Switch
                    checked={r.isActive}
                    disabled={busyId === r.id}
                    onChange={(v) => toggle(r, v)}
                    label={r.isActive ? "Désactiver" : "Activer"}
                  />
                  <RowActions onEdit={() => openForm(r)} onDelete={() => setToDelete(r)} />
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="border-y border-line text-left text-xs text-ink-3">
                    <th className="px-5 py-2.5 font-medium">Nom</th>
                    <th className="w-40 px-3 py-2.5 font-medium">Active</th>
                    <th className="w-24 px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r) => (
                    <tr key={r.id} className="group border-b border-line/70 last:border-0 hover:bg-surface-2/50">
                      <td className="px-5 py-3">
                        <span className="flex items-center gap-2.5">
                          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: r.color }} />
                          <span className={cn("font-medium", r.isActive ? "text-ink" : "text-ink-3")}>{r.name}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex items-center gap-2">
                          <Switch
                            checked={r.isActive}
                            disabled={busyId === r.id}
                            onChange={(v) => toggle(r, v)}
                            label={r.isActive ? "Désactiver" : "Activer"}
                          />
                          <span className="text-xs text-ink-3">{r.isActive ? "Active" : "Inactive"}</span>
                        </span>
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
        <PagerBar
          page={currentPage}
          pageCount={pageCount}
          size={size}
          total={visible.length}
          onPage={setPage}
          onSize={(n) => {
            setSize(n);
            setPage(1);
          }}
        >
          {visible.length} catégorie{visible.length > 1 ? "s" : ""}
        </PagerBar>
      </Card>

      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Modifier la catégorie" : "Nouvelle catégorie"}
      >
        <CategoryForm editing={editing} onClose={() => setFormOpen(false)} />
      </Dialog>

      <ImportDialog<CategoryImportRow>
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importer des catégories"
        columnsHelp="Colonnes : Nom (obligatoire), Couleur (#RRGGBB, facultatif), Active (Oui / Non, facultatif)"
        templateHref="/api/categories/template"
        storageKey="categories"
        preview={previewCategoryImport}
        commit={commitCategoryImport}
        columns={[
          {
            header: "Nom",
            cell: (r) => (
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
                {r.name}
              </span>
            ),
          },
          { header: "Couleur", cell: (r) => <span className="font-mono text-xs">{r.color}</span> },
          { header: "Active", cell: (r) => (r.isActive ? "Oui" : "Non") },
        ]}
      />

      <Dialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        size="sm"
        title={`Supprimer « ${toDelete?.name ?? ""} » ?`}
        description={
          toDelete && toDelete.txCount > 0
            ? `${toDelete.txCount} transaction(s) utilisent cette catégorie : elle ne peut pas être supprimée. Désactivez-la pour qu'elle ne soit plus proposée, l'historique sera conservé.`
            : "Aucune transaction n'utilise cette catégorie. La suppression est définitive."
        }
        footer={
          toDelete && toDelete.txCount > 0 ? (
            <>
              <Button onClick={() => setToDelete(null)}>Fermer</Button>
              {toDelete.isActive && (
                <Button
                  variant="primary"
                  onClick={() => {
                    toggle(toDelete, false);
                    setToDelete(null);
                  }}
                >
                  Désactiver
                </Button>
              )}
            </>
          ) : (
            <>
              <Button onClick={() => setToDelete(null)}>Annuler</Button>
              <Button variant="danger" onClick={confirmDelete} disabled={deleting}>
                {deleting ? "Suppression…" : "Supprimer"}
              </Button>
            </>
          )
        }
      />
    </>
  );
}
