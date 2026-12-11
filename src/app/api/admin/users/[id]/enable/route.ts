import { adminUserAction } from "@/lib/admin-route";

/** POST /api/admin/users/:id/enable → réactive l'accès. */
export const POST = adminUserAction(() => ({ isActive: true }));
