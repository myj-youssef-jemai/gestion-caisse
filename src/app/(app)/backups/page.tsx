import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { backupsEnabled, listBackups } from "@/lib/backups";
import { BackupsView } from "./backups-view";

export const metadata: Metadata = { title: "Sauvegardes" };

/** Sauvegardes des données, rangées sur le serveur (BACKUP_DIR). */
export default async function BackupsPage() {
  await requireUser();
  if (!backupsEnabled()) notFound();
  return <BackupsView backups={listBackups()} />;
}
