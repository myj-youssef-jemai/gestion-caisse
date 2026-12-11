import { login } from "@/lib/auth";
import { SESSION_DURATION_S } from "@/lib/session-token";
import { apiError, json, readJson } from "@/lib/api";

/**
 * POST /api/auth/login  { "username": "...", "password": "..." }
 * → 200 { token, tokenType: "Bearer", expiresIn, user }  (+ cookie de session)
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return apiError(400, "Corps JSON attendu.");
  const res = await login(String(body.username ?? ""), String(body.password ?? ""));
  if (!res.ok) return apiError(res.status, res.error);
  return json({ token: res.token, tokenType: "Bearer", expiresIn: SESSION_DURATION_S, user: res.user });
}
