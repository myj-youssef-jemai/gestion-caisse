import { apiError, authenticateApi, json, readJson } from "@/lib/api";
import { createUser, createUserSchema, listUsers, zodMessage } from "@/lib/users-admin";

/** GET /api/admin/users → liste des utilisateurs (ADMIN uniquement). */
export async function GET() {
  const auth = await authenticateApi({ role: "ADMIN" });
  if (auth.error) return auth.error;
  return json({ users: await listUsers() });
}

/**
 * POST /api/admin/users
 * { "username": "cliente", "password": "MotDePasse1", "role"?: "USER"|"ADMIN", "isActive"?: true, "mustChangePassword"?: false }
 */
export async function POST(request: Request) {
  const auth = await authenticateApi({ role: "ADMIN" });
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!body) return apiError(400, "Corps JSON attendu.");
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) return apiError(400, zodMessage(parsed.error));
  const res = await createUser(parsed.data);
  if (!res.ok) return apiError(res.status, res.error);
  return json({ user: res.data }, 201);
}
