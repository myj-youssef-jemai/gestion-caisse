import { adminUserAction } from "@/lib/admin-route";

/** POST /api/admin/users/:id/force-password-change → l'utilisateur devra changer son mot de passe. */
export const POST = adminUserAction(() => ({ mustChangePassword: true }));
