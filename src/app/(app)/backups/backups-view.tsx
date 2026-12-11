"use client";

import { DatabaseBackup, Download, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { PagerBar } from "@/components/pagination";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/format";
import type { BackupInfo, BackupKind } from "@/lib/backups";
import { DEFAULT_PAGE_SIZE } from "@/lib/paging";
import { cn } from "@/lib/utils";
import { createBackupAction, deleteBackupAction, restoreBackupAction } from "./actions";

const KIND_LABEL: Record<BackupKind, string> = {
  auto: "Automatique",
  manuelle: "Manuelle",
  "avant-restauration": "Avant restauration",
  "avant-mise-a-jour": "Avant mise à jour",
  importee: "Importée",
  autre: "Autre",
};

function KindBadge({ backup }: { backup: BackupInfo }) {
  return (
    <span
      className={cn(
        "rounded-md px-2 py-0.5 text-xs font-medium",
        backup.kind === "auto" ? "bg-surface-2 text-ink-2" : "bg-surface-3/70 text-ink",
      )}
      title={backup.name}
    >
      {KIND_LABEL[backup.kind]}
    </span>
  );
}

function BackupActions({
  backup,
  onRestore,
  onDelete,
  className,
}: {
  backup: BackupInfo;
  onRestore: (b: BackupInfo) => void;
  onDelete: (b: BackupInfo) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex shrink-0 justify-end gap-0.5", className)}>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Restaurer"
        title="Restaurer cette sauvegarde"
        onClick={() => onRestore(backup)}
      >
        <RotateCcw size={15} />
      </Button>
      <a
        href={`/api/backups/${encodeURIComponent(backup.name)}`}
        className={buttonClass("ghost", "icon")}
        aria-label="Télécharger"
        title="Télécharger (pour en garder une copie ailleurs)"
      >
        <Download size={15} />
      </a>
      <Button variant="ghost" size="icon" aria-label="Supprimer" title="Supprimer" onClick={() => onDelete(backup)}>
        <Trash2 size={15} />
      </Button>
    </div>
  );
}

const sizeLabel = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} Ko`
    : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;

export function BackupsView({ backups }: { backups: BackupInfo[] }) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [size, setSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [toRestore, setToRestore] = useState<BackupInfo | null>(null);
  const [toDelete, setToDelete] = useState<BackupInfo | null>(null);
  const [toImport, setToImport] = useState<File | null>(null);
  /** Restauration faite : toutes les sessions sont révoquées, on repart de la page de connexion. */
  const [restoring, setRestoring] = useState(false);
  const afterRestore = () => {
    setRestoring(true);
    router.replace("/login");
  };
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const pageCount = Math.max(1, Math.ceil(backups.length / size));
  const current = Math.min(page, pageCount);
  const rows = backups.slice((current - 1) * size, current * size);

  const act = (op: () => Promise<{ ok: boolean; message?: string; error?: string }>, after?: () => void) =>
    startTransition(async () => {
      const res = await op();
      if (res.ok) toast(res.message ?? "Fait.");
      else toast(res.error ?? "Opération impossible.", "error");
      after?.();
    });

  const restore = (b: BackupInfo) =>
    startTransition(async () => {
      const res = await restoreBackupAction(b.name);
      setToRestore(null);
      if (res.ok) afterRestore();
      else toast(res.error, "error");
    });

  const importFile = (file: File) =>
    startTransition(async () => {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/backups/import", { method: "POST", body: fd }).catch(() => null);
      setToImport(null);
      if (fileRef.current) fileRef.current.value = "";
      if (res?.ok) afterRestore();
      else toast((await res?.json().catch(() => null))?.error ?? "Import impossible.", "error");
    });

  return (
    <>
      <PageHeader
        title="Sauvegardes"
        description="Copies de vos données, sur le serveur. Une sauvegarde est faite automatiquement chaque nuit ; téléchargez-en une de temps en temps pour garder une copie chez vous."
        actions={
          <>
            <Button onClick={() => fileRef.current?.click()} disabled={pending}>
              <Upload size={16} /> Importer une sauvegarde
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".db"
              className="sr-only"
              aria-label="Fichier de sauvegarde à importer"
              onChange={(e) => setToImport(e.target.files?.[0] ?? null)}
            />
            <Button variant="primary" onClick={() => act(createBackupAction)} disabled={pending}>
              <Plus size={16} /> Créer une sauvegarde
            </Button>
          </>
        }
      />

      <Card>
        {backups.length === 0 ? (
          <EmptyState icon={<DatabaseBackup size={20} />} title="Aucune sauvegarde">
            Créez une sauvegarde, ou attendez la sauvegarde automatique du jour.
          </EmptyState>
        ) : (
          <>
            {/* Téléphone : liste, boutons toujours visibles (le tableau ferait défiler les boutons hors de l'écran). */}
            <ul className="md:hidden">
              {rows.map((b) => (
                <li
                  key={b.name}
                  className="flex items-center gap-2 border-b border-line/70 py-2.5 pr-1 pl-3 last:border-0 min-[360px]:gap-3 min-[360px]:pr-2 min-[360px]:pl-4"
                >
                  <div className="min-w-0 flex-1">
                    <p className="tabular text-sm font-medium text-ink">{formatDateTime(b.createdAt)}</p>
                    <p className="mt-1 flex items-center gap-2 text-xs text-ink-3">
                      <KindBadge backup={b} />
                      <span className="tabular">{sizeLabel(b.size)}</span>
                    </p>
                  </div>
                  <BackupActions backup={b} onRestore={setToRestore} onDelete={setToDelete} />
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-ink-3">
                    <th className="w-56 px-5 py-2.5 font-medium">Date</th>
                    <th className="px-3 py-2.5 font-medium">Type</th>
                    <th className="w-28 px-3 py-2.5 text-right font-medium">Taille</th>
                    <th className="w-36 px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((b) => (
                    <tr key={b.name} className="group border-b border-line/70 last:border-0 hover:bg-surface-2/50">
                      <td className="tabular px-5 py-3 whitespace-nowrap text-ink">{formatDateTime(b.createdAt)}</td>
                      <td className="px-3 py-3">
                        <KindBadge backup={b} />
                      </td>
                      <td className="tabular px-3 py-3 text-right whitespace-nowrap text-ink-2">{sizeLabel(b.size)}</td>
                      <td className="px-5 py-3">
                        <BackupActions
                          backup={b}
                          onRestore={setToRestore}
                          onDelete={setToDelete}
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
          page={current}
          pageCount={pageCount}
          size={size}
          total={backups.length}
          onPage={setPage}
          onSize={(n) => {
            setSize(n);
            setPage(1);
          }}
        >
          {backups.length} sauvegarde{backups.length > 1 ? "s" : ""}
        </PagerBar>
      </Card>

      <ConfirmDialog
        open={!!toRestore}
        onClose={() => setToRestore(null)}
        onConfirm={() => toRestore && restore(toRestore)}
        pending={pending}
        title="Restaurer cette sauvegarde ?"
        description={
          toRestore &&
          `Les données actuelles seront remplacées par celles du ${formatDateTime(toRestore.createdAt)}. Elles sont d'abord sauvegardées (« Avant restauration ») : vous pourrez revenir en arrière. Il faudra ensuite vous reconnecter.`
        }
        confirmLabel="Restaurer"
        pendingLabel="Restauration…"
      />

      <ConfirmDialog
        open={!!toImport}
        onClose={() => {
          setToImport(null);
          if (fileRef.current) fileRef.current.value = "";
        }}
        onConfirm={() => toImport && importFile(toImport)}
        pending={pending}
        title="Importer cette sauvegarde ?"
        description={
          toImport &&
          `« ${toImport.name} » remplacera les données actuelles. Elles sont d'abord sauvegardées (« Avant restauration »), et le fichier importé est conservé dans la liste. Il faudra ensuite vous reconnecter.`
        }
        confirmLabel="Importer"
        pendingLabel="Import…"
      />

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() =>
          toDelete &&
          act(
            () => deleteBackupAction(toDelete.name),
            () => setToDelete(null),
          )
        }
        pending={pending}
        title="Supprimer cette sauvegarde ?"
        description={toDelete && `Sauvegarde du ${formatDateTime(toDelete.createdAt)}. Cette action est définitive.`}
      />

      {restoring && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-bg/90 backdrop-blur-sm" role="status">
          <div className="flex flex-col items-center gap-3 text-center">
            <DatabaseBackup size={28} className="animate-pulse text-ink-2" />
            <p className="text-base font-semibold text-ink">Restauration des données…</p>
            <p className="text-sm text-ink-3">Données restaurées. Veuillez vous reconnecter.</p>
          </div>
        </div>
      )}
    </>
  );
}
