import { adminUserAction } from "@/lib/admin-route";

/** POST /api/admin/users/:id/disable → désactive l'accès (sessions ouvertes coupées). */
export const POST = adminUserAction(() => ({ isActive: false }));
