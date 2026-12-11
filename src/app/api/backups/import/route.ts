import { apiError, authenticateApi, json } from "@/lib/api";
import { BackupRejected, backupsEnabled, restoreBackup, saveImported } from "@/lib/backups";

/** Taille maximale d'une sauvegarde importée (une base de plusieurs années tient en quelques Mo). */
const MAX_BYTES = 200 * 1024 * 1024;

/**
 * POST /api/backups/import  (formulaire, champ « file ») — seulement si BACKUP_DIR est défini.
 * Le fichier est vérifié et conservé dans la liste (« Importée »), les données actuelles sont sauvegardées
 * (« Avant restauration »), puis le fichier est restauré.
 */
export async function POST(request: Request) {
  const auth = await authenticateApi();
  if (auth.error) return auth.error;
  if (!backupsEnabled()) return apiError(404, "Introuvable.");

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return apiError(400, "Choisissez un fichier de sauvegarde.");
  if (file.size > MAX_BYTES) return apiError(400, "Fichier trop volumineux pour une sauvegarde.");

  try {
    const name = await saveImported(new Uint8Array(await file.arrayBuffer()));
    await restoreBackup(name);
    return json({ ok: true, name });
  } catch (e) {
    if (e instanceof BackupRejected) return apiError(400, e.message);
    throw e;
  }
}
