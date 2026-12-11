import { authenticateApi, json } from "@/lib/api";

/** GET /api/auth/me → utilisateur connecté. */
export async function GET() {
  const auth = await authenticateApi({ allowMustChange: true });
  if (auth.error) return auth.error;
  return json({ user: auth.user });
}
