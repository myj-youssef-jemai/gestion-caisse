import "server-only";
import { apiError, authenticateApi, json } from "./api";
import { updateUser, type updateUserSchema } from "./users-admin";
import type { z } from "zod";

type Patch = z.output<typeof updateUserSchema>;

/** Fabrique un handler POST /api/admin/users/:id/<action> appliquant un patch fixe ou calculé. */
export function adminUserAction(build: (body: Record<string, unknown>) => Patch | { error: string }) {
  return async (request: Request, ctx: { params: Promise<{ id: string }> }) => {
    const auth = await authenticateApi({ role: "ADMIN" });
    if (auth.error) return auth.error;
    const id = Number((await ctx.params).id);
    if (!Number.isInteger(id)) return apiError(404, "Utilisateur introuvable.");
    let body: Record<string, unknown> = {};
    try {
      const text = await request.text();
      if (text) body = JSON.parse(text);
    } catch {
      return apiError(400, "Corps JSON invalide.");
    }
    const patch = build(body);
    if ("error" in patch) return apiError(400, String(patch.error));
    const res = await updateUser(auth.user, id, patch);
    return res.ok ? json({ user: res.data }) : apiError(res.status, res.error);
  };
}
