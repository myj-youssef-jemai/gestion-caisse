import { clearSession } from "@/lib/auth";
import { json } from "@/lib/api";

/** POST /api/auth/logout → supprime le cookie de session. */
export async function POST() {
  await clearSession();
  return json({ ok: true });
}
