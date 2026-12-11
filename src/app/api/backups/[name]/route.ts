import fs from "node:fs";
import { apiError, authenticateApi } from "@/lib/api";
import { backupPath, backupsEnabled } from "@/lib/backups";

export const dynamic = "force-dynamic";

/** GET /api/backups/:nom → télécharge une sauvegarde (ex. pour en garder une copie chez soi). Base en fichier uniquement. */
export async function GET(_request: Request, ctx: RouteContext<"/api/backups/[name]">) {
  const auth = await authenticateApi();
  if (auth.error) return auth.error;
  if (!backupsEnabled()) return apiError(404, "Introuvable.");
  const name = decodeURIComponent((await ctx.params).name);
  const file = backupPath(name);
  if (!file) return apiError(404, "Sauvegarde introuvable.");
  return new Response(new Uint8Array(fs.readFileSync(file)), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
