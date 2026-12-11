import type { NextRequest } from "next/server";
import { apiError, authenticateApi, json, readJson } from "@/lib/api";
import { getUser, updateUser, updateUserSchema, zodMessage } from "@/lib/users-admin";

/** GET /api/admin/users/:id */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/admin/users/[id]">) {
  const auth = await authenticateApi({ role: "ADMIN" });
  if (auth.error) return auth.error;
  const id = Number((await ctx.params).id);
  const user = Number.isInteger(id) ? await getUser(id) : null;
  return user ? json({ user }) : apiError(404, "Utilisateur introuvable.");
}

/**
 * PATCH /api/admin/users/:id
 * { "username"?, "password"?, "role"?, "isActive"?, "mustChangePassword"? }
 */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/admin/users/[id]">) {
  const auth = await authenticateApi({ role: "ADMIN" });
  if (auth.error) return auth.error;
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return apiError(404, "Utilisateur introuvable.");
  const body = await readJson(request);
  if (!body) return apiError(400, "Corps JSON attendu.");
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) return apiError(400, zodMessage(parsed.error));
  const res = await updateUser(auth.user, id, parsed.data);
  return res.ok ? json({ user: res.data }) : apiError(res.status, res.error);
}
