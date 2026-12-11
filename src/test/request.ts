import { NextRequest } from "next/server";
import { expect } from "vitest";
import { db } from "@/db";
import { users, type User } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { SESSION_COOKIE, signSession } from "@/lib/session-token";

import { request } from "./request-store";

/** Outils pour appeler pour de vrai Server Actions et routes API, sans serveur. */
export { request };

export function resetRequest() {
  request.headers = new Headers();
  request.cookies.clear();
}

export const PASSWORD = "MotDePasse1";

export async function createUser(username: string, values: Partial<typeof users.$inferInsert> = {}): Promise<User> {
  const [u] = await db
    .insert(users)
    .values({ username, passwordHash: await hashPassword(PASSWORD), ...values })
    .returning();
  return u;
}

export const tokenFor = (u: Pick<User, "id" | "username" | "role" | "sessionVersion">) =>
  signSession({ uid: u.id, username: u.username, role: u.role, v: u.sessionVersion });

/** Ouvre une session (cookie) pour cet utilisateur. */
export async function signIn(u: User) {
  resetRequest();
  request.cookies.set(SESSION_COOKIE, await tokenFor(u));
}

// `never` : accepte toute route, quel que soit le type de ses paramètres.
type RouteHandler = (req: NextRequest, ctx: never) => Promise<Response>;

/** Appelle une route API comme le ferait un client HTTP (jeton Bearer facultatif). */
export async function call(
  handler: RouteHandler,
  opts: { method?: string; path?: string; body?: unknown; token?: string; params?: Record<string, string> } = {},
) {
  const headers = new Headers({ "content-type": "application/json" });
  if (opts.token) headers.set("authorization", `Bearer ${opts.token}`);
  request.headers = headers;
  const body =
    opts.body === undefined ? undefined : typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
  const req = new NextRequest(`http://localhost${opts.path ?? "/api"}`, {
    method: opts.method ?? "GET",
    headers,
    body,
  });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? {}) } as never);
  const isJson = res.headers.get("content-type")?.includes("json");
  return { status: res.status, json: isJson ? await res.json() : undefined, res };
}

/** Erreur levée par `redirect()` de Next : on vérifie sa destination. */
export const redirectTo = (path: string) => expect.objectContaining({ digest: expect.stringContaining(`;${path};`) });
