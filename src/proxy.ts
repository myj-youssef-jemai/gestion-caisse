import { NextResponse, type NextRequest } from "next/server";
import { extractToken, SESSION_COOKIE, verifySession } from "@/lib/session-token";

const PUBLIC_API = ["/api/auth/login", "/api/auth/logout"];
/**
 * Accessibles sans session : connexion, et manifeste d'application, que le navigateur télécharge sans cookie
 * pour l'installation sur l'écran d'accueil.
 */
const PUBLIC_PAGES = ["/login", "/manifest.webmanifest"];

// Vérification optimiste (signature du jeton). Les pages, Server Actions et routes API
// revérifient ensuite en base : compte actif, version de session, changement de mot de passe exigé.
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = extractToken(request.headers.get("authorization"), request.cookies.get(SESSION_COOKIE)?.value);
  const session = await verifySession(token);

  if (pathname.startsWith("/api/")) {
    if (!session && !PUBLIC_API.includes(pathname)) {
      return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
    }
    return NextResponse.next();
  }

  if (!session && !PUBLIC_PAGES.includes(pathname)) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|ico|jpg|webp)$).*)"],
};
