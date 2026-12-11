import "server-only";
import { getCurrentUser, type CurrentUser } from "./auth";

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function apiError(status: number, error: string, details?: unknown) {
  return json(details ? { error, details } : { error }, status);
}

/**
 * Authentifie une requête API (cookie de session ou en-tête Authorization: Bearer).
 * Retourne l'utilisateur, ou une réponse d'erreur prête à renvoyer.
 */
export async function authenticateApi(
  opts: { role?: "ADMIN"; allowMustChange?: boolean } = {},
): Promise<{ user: CurrentUser; error?: never } | { user?: never; error: Response }> {
  const user = await getCurrentUser();
  if (!user) return { error: apiError(401, "Non authentifié.") };
  if (user.mustChangePassword && !opts.allowMustChange) {
    return { error: apiError(403, "Changement de mot de passe requis.", { code: "PASSWORD_CHANGE_REQUIRED" }) };
  }
  if (opts.role && user.role !== opts.role) return { error: apiError(403, "Accès réservé à l'administrateur.") };
  return { user };
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
