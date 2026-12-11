"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { BackupRejected, backupsEnabled, createBackup, deleteBackup, restoreBackup } from "@/lib/backups";
import type { ActionResult } from "@/lib/utils";

/** Exécute une opération de sauvegarde (BACKUP_DIR défini), avec un message clair en cas de refus. */
async function run(op: () => unknown | Promise<unknown>, message: string): Promise<ActionResult> {
  await requireUser();
  if (!backupsEnabled()) return { ok: false, error: "Les sauvegardes ne sont pas disponibles ici." };
  try {
    await op();
  } catch (e) {
    if (e instanceof BackupRejected) return { ok: false, error: e.message };
    throw e;
  }
  revalidatePath("/backups");
  return { ok: true, message };
}

export async function createBackupAction() {
  return run(() => createBackup(), "Sauvegarde créée.");
}

export async function restoreBackupAction(name: string) {
  return run(() => restoreBackup(name), "Restauration en cours…");
}

export async function deleteBackupAction(name: string) {
  return run(() => deleteBackup(name), "Sauvegarde supprimée.");
}
