import { changeOwnPassword } from "@/lib/auth";
import { apiError, authenticateApi, json, readJson } from "@/lib/api";

/**
 * POST /api/auth/change-password  { "currentPassword": "...", "newPassword": "..." }
 * → 200 { token }  (nouveau jeton ; les autres sessions sont invalidées)
 */
export async function POST(request: Request) {
  const auth = await authenticateApi({ allowMustChange: true });
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!body) return apiError(400, "Corps JSON attendu.");
  const res = await changeOwnPassword(auth.user.id, String(body.currentPassword ?? ""), String(body.newPassword ?? ""));
  if (!res.ok) return apiError(400, res.error);
  return json({ ok: true, token: res.token, tokenType: "Bearer" });
}
