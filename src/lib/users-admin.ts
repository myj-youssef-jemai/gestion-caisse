import "server-only";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, isUniqueViolation } from "@/db";
import { ROLES, users } from "@/db/schema";
import { hashPassword, toPublicUser, type CurrentUser } from "./auth";
import { PASSWORD_RULE, validatePassword } from "./password";

type Result<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

const usernameSchema = z
  .string()
  .trim()
  .min(3, "Identifiant : 3 caractères minimum.")
  .max(50)
  .regex(/^[a-zA-Z0-9._@-]+$/, "Identifiant : lettres, chiffres et . _ @ - uniquement.");
const passwordSchema = z.string().refine((p) => !validatePassword(p), PASSWORD_RULE);

export const createUserSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  role: z.enum(ROLES).default("USER"),
  isActive: z.boolean().default(true),
  mustChangePassword: z.boolean().default(false),
});

export const updateUserSchema = z
  .object({
    username: usernameSchema.optional(),
    password: passwordSchema.optional(),
    role: z.enum(ROLES).optional(),
    isActive: z.boolean().optional(),
    mustChangePassword: z.boolean().optional(),
  })
  .strict();

export function zodMessage(e: z.ZodError) {
  return e.issues
    .map((i) => {
      if (i.code === "unrecognized_keys") return `Champ(s) non autorisé(s) : ${i.keys.join(", ")}`;
      if (i.code === "invalid_type") return `${i.path.join(".")} : type invalide (${i.expected} attendu)`;
      return i.path.length ? `${i.path.join(".")} : ${i.message}` : i.message;
    })
    .join(" ; ");
}

export async function listUsers(): Promise<CurrentUser[]> {
  const rows = await db.select().from(users).orderBy(asc(users.id));
  return rows.map(toPublicUser);
}

export async function getUser(id: number): Promise<CurrentUser | null> {
  const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return u ? toPublicUser(u) : null;
}

const USERNAME_TAKEN = { ok: false, status: 409, error: "Cet identifiant est déjà utilisé." } as const;

/** Identifiants comparés sans tenir compte des majuscules : « Houda » et « houda » sont le même compte. */
async function usernameTaken(username: string, exceptId?: number) {
  const [u] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(sql`lower(${users.username}) = lower(${username})`, exceptId ? ne(users.id, exceptId) : undefined))
    .limit(1);
  return !!u;
}

export async function createUser(input: z.output<typeof createUserSchema>): Promise<Result<CurrentUser>> {
  if (await usernameTaken(input.username)) return USERNAME_TAKEN;
  try {
    const [u] = await db
      .insert(users)
      .values({
        username: input.username,
        passwordHash: await hashPassword(input.password),
        role: input.role,
        isActive: input.isActive,
        mustChangePassword: input.mustChangePassword,
      })
      .returning();
    return { ok: true, data: toPublicUser(u) };
  } catch (e) {
    if (isUniqueViolation(e)) return USERNAME_TAKEN;
    throw e;
  }
}

/**
 * Mise à jour par l'administrateur.
 * Changer le mot de passe ou désactiver le compte invalide les sessions ouvertes de l'utilisateur.
 */
export async function updateUser(
  actor: CurrentUser,
  id: number,
  patch: z.output<typeof updateUserSchema>,
): Promise<Result<CurrentUser>> {
  const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!u) return { ok: false, status: 404, error: "Utilisateur introuvable." };
  if (Object.keys(patch).length === 0) return { ok: false, status: 400, error: "Aucune modification fournie." };

  if (patch.username && patch.username !== u.username && (await usernameTaken(patch.username, id))) {
    return USERNAME_TAKEN;
  }

  // Garde-fous : on ne se bloque pas soi-même et il reste toujours un admin actif.
  const losesAdmin = u.role === "ADMIN" && u.isActive && (patch.isActive === false || patch.role === "USER");
  if (losesAdmin && actor.id === id) {
    return { ok: false, status: 400, error: "Vous ne pouvez pas retirer vos propres droits d'administrateur." };
  }
  // « Il reste un autre administrateur actif » est vérifié dans l'ordre UPDATE lui-même, pas avant : deux
  // administrateurs qui se retirent leurs droits au même moment verraient chacun l'autre encore actif.
  // SQLite exécute les écritures une à une : la seconde voit le résultat de la première et ne modifie rien.
  const keepsAnotherAdmin = sql`EXISTS (SELECT 1 FROM users AS autre
    WHERE autre.role = 'ADMIN' AND autre.is_active = 1 AND autre.id <> ${id})`;

  // Le drapeau mustChangePassword est relu à chaque requête : l'utilisateur est redirigé immédiatement,
  // sans être déconnecté. Un nouveau mot de passe ou une désactivation coupent en revanche ses sessions.
  const revoke = patch.password !== undefined || patch.isActive === false;
  const [updated] = await db
    .update(users)
    .set({
      ...(patch.username !== undefined && { username: patch.username }),
      ...(patch.role !== undefined && { role: patch.role }),
      ...(patch.isActive !== undefined && { isActive: patch.isActive }),
      ...(patch.mustChangePassword !== undefined && { mustChangePassword: patch.mustChangePassword }),
      ...(patch.password !== undefined && { passwordHash: await hashPassword(patch.password) }),
      ...(revoke && { sessionVersion: u.sessionVersion + 1 }),
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(users.id, id), losesAdmin ? keepsAnotherAdmin : undefined))
    .returning();
  if (!updated) {
    return losesAdmin
      ? { ok: false, status: 400, error: "Il doit rester au moins un administrateur actif." }
      : { ok: false, status: 404, error: "Utilisateur introuvable." }; // supprimé entre-temps
  }
  return { ok: true, data: toPublicUser(updated) };
}
