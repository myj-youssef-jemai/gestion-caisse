import "server-only";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { users, type User } from "@/db/schema";
import { validatePassword } from "./password";
import { clearFailures, isBlocked, recordFailure } from "./rate-limit";
import { extractToken, SESSION_COOKIE, SESSION_DURATION_S, signSession, verifySession } from "./session-token";

export type CurrentUser = {
  id: number;
  username: string;
  role: "ADMIN" | "USER";
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export function toPublicUser(u: User): CurrentUser {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    isActive: u.isActive,
    mustChangePassword: u.mustChangePassword,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

/* ------------------------------------------------------------------ */
/* Mots de passe                                                        */
/* ------------------------------------------------------------------ */

/** Coût du hachage bcrypt : 12 en production ; les tests l'abaissent (BCRYPT_COST) pour rester rapides. */
const BCRYPT_COST = Number(process.env.BCRYPT_COST) || 12;

export function hashPassword(pw: string) {
  return bcrypt.hash(pw, BCRYPT_COST);
}

let dummyHash: string | undefined;
export async function verifyPassword(pw: string, hash: string | undefined) {
  // Hash factice : temps de réponse constant quand l'identifiant n'existe pas.
  dummyHash ??= await bcrypt.hash("compte-inexistant-0", BCRYPT_COST);
  const ok = await bcrypt.compare(pw, hash ?? dummyHash);
  return ok && !!hash;
}

/* ------------------------------------------------------------------ */
/* Administrateur par défaut (variables d'environnement)                */
/* ------------------------------------------------------------------ */

let adminEnsured = false;

/** Crée le compte ADMIN à partir de ADMIN_USERNAME / ADMIN_PASSWORD s'il n'existe encore aucun admin. */
export async function ensureDefaultAdmin() {
  if (adminEnsured) return;
  const [anyAdmin] = await db.select({ id: users.id }).from(users).where(eq(users.role, "ADMIN")).limit(1);
  if (!anyAdmin) {
    const username = (process.env.ADMIN_USERNAME || "admin").trim();
    const password = process.env.ADMIN_PASSWORD ?? "";
    if (password.length < 8) {
      console.warn("[auth] ADMIN_PASSWORD absent ou trop court : compte admin par défaut non créé.");
      return;
    }
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
    if (taken) {
      console.warn(`[auth] L'identifiant « ${username} » est déjà utilisé : compte admin par défaut non créé.`);
      return;
    }
    await db.insert(users).values({ username, passwordHash: await hashPassword(password), role: "ADMIN" });
    console.info(`[auth] Compte administrateur « ${username} » créé.`);
  }
  adminEnsured = true;
}

/* ------------------------------------------------------------------ */
/* Session                                                              */
/* ------------------------------------------------------------------ */

/**
 * Utilisateur de la requête, revérifié en base : compte supprimé, désactivé ou session révoquée → null.
 * Mémorisé le temps d'une requête : le layout et la page peuvent l'appeler sans requête SQL en double.
 */
export const getCurrentUser = cache(async function getCurrentUser(): Promise<CurrentUser | null> {
  const h = await headers();
  const token = extractToken(h.get("authorization"), (await cookies()).get(SESSION_COOKIE)?.value);
  const payload = await verifySession(token);
  if (!payload) return null;
  const [u] = await db.select().from(users).where(eq(users.id, payload.uid)).limit(1);
  // Compte supprimé, désactivé, ou mot de passe changé depuis : la session n'est plus valable.
  if (!u || !u.isActive || u.sessionVersion !== payload.v) return null;
  return toPublicUser(u);
});

/**
 * À appeler dans chaque page et Server Action (pas seulement dans le layout, qui n'est pas ré-exécuté
 * lors d'une navigation interne) : redirige vers /login, ou vers /password si un changement est exigé.
 */
export async function requireUser(opts: { allowMustChange?: boolean } = {}): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !opts.allowMustChange) redirect("/password");
  return user;
}

export async function issueSession(u: Pick<User, "id" | "username" | "role" | "sessionVersion">) {
  const token = await signSession({ uid: u.id, username: u.username, role: u.role, v: u.sessionVersion });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_S,
  });
  return token;
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/* ------------------------------------------------------------------ */
/* Connexion & changement de mot de passe (partagés UI / API)          */
/* ------------------------------------------------------------------ */

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

export type LoginResult =
  { ok: true; user: CurrentUser; token: string } | { ok: false; error: string; status: 400 | 401 | 403 | 429 };

export async function login(usernameRaw: string, password: string): Promise<LoginResult> {
  await ensureDefaultAdmin();
  const username = usernameRaw.trim();
  const ip = await clientIp();
  if (await isBlocked(ip)) {
    return { ok: false, error: "Trop de tentatives. Réessayez dans quelques minutes.", status: 429 };
  }
  if (!username || !password) return { ok: false, error: "Identifiant et mot de passe requis.", status: 400 };

  // Identifiant sans distinction de majuscules (claviers de téléphone) ; l'identifiant exact reste prioritaire.
  const matches = await db
    .select()
    .from(users)
    .where(sql`lower(${users.username}) = lower(${username})`);
  const u = matches.find((m) => m.username === username) ?? (matches.length === 1 ? matches[0] : undefined);
  const valid = await verifyPassword(password, u?.passwordHash);
  if (!u || !valid) {
    await recordFailure(ip);
    return { ok: false, error: "Identifiant ou mot de passe incorrect.", status: 401 };
  }
  if (!u.isActive) return { ok: false, error: "Ce compte est désactivé. Contactez l'administrateur.", status: 403 };

  await clearFailures(ip);
  const lastLoginAt = new Date().toISOString();
  await db.update(users).set({ lastLoginAt }).where(eq(users.id, u.id));
  const token = await issueSession(u);
  return { ok: true, user: toPublicUser({ ...u, lastLoginAt }), token };
}

export type ChangePasswordResult =
  { ok: true; token: string } | { ok: false; error: string; field?: "current" | "next" };

export async function changeOwnPassword(userId: number, current: string, next: string): Promise<ChangePasswordResult> {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!u) return { ok: false, error: "Utilisateur introuvable." };
  if (!(await verifyPassword(current, u.passwordHash))) {
    return { ok: false, error: "Mot de passe actuel incorrect.", field: "current" };
  }
  const invalid = validatePassword(next);
  if (invalid) return { ok: false, error: invalid, field: "next" };
  if (current === next)
    return { ok: false, error: "Le nouveau mot de passe doit être différent de l'actuel.", field: "next" };

  const sessionVersion = u.sessionVersion + 1;
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(next),
      mustChangePassword: false,
      sessionVersion,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(users.id, u.id));
  // Les autres sessions sont invalidées ; la session courante est renouvelée.
  const token = await issueSession({ ...u, sessionVersion });
  return { ok: true, token };
}
