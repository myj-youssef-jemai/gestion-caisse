import { adminUserAction } from "@/lib/admin-route";
import { validatePassword } from "@/lib/password";

/**
 * POST /api/admin/users/:id/reset-password  { "password": "Nouveau1", "mustChangePassword"?: true }
 * Définit manuellement un mot de passe. Par défaut, l'utilisateur devra le changer à sa prochaine connexion.
 */
export const POST = adminUserAction((body) => {
  const password = typeof body.password === "string" ? body.password : "";
  const invalid = validatePassword(password);
  if (invalid) return { error: `password : ${invalid}` };
  return { password, mustChangePassword: body.mustChangePassword !== false };
});
