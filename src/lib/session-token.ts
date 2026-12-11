// Signature / vérification du jeton de session (utilisable dans proxy.ts et côté serveur).
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "caisse_session";
export const SESSION_DURATION_S = 60 * 60 * 24 * 7; // 7 jours

export type SessionPayload = { uid: number; username: string; role: "ADMIN" | "USER"; v: number };

function getKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET manquant ou trop court (32 caractères minimum).");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_S}s`)
    .sign(getKey());
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getKey(), { algorithms: ["HS256"] });
    const { uid, username, role, v } = payload;
    if (typeof uid !== "number" || typeof username !== "string" || typeof v !== "number") return null;
    if (role !== "ADMIN" && role !== "USER") return null;
    return { uid, username, role, v };
  } catch {
    return null;
  }
}

/** Jeton depuis l'en-tête Authorization: Bearer … ou, à défaut, le cookie de session. */
export function extractToken(authorization: string | null, cookieValue: string | undefined) {
  if (authorization && /^bearer\s+/i.test(authorization)) return authorization.replace(/^bearer\s+/i, "").trim();
  return cookieValue;
}
