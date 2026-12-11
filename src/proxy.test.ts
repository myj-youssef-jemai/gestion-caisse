import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "./proxy";
import { SESSION_COOKIE, signSession } from "./lib/session-token";

const get = (path: string, cookie?: string) =>
  proxy(
    new NextRequest(`http://localhost${path}`, { headers: cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {} }),
  );

describe("proxy (vérification rapide de la session)", () => {
  it("renvoie vers /login en gardant la page demandée", async () => {
    const res = await get("/transactions?from=&to=");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/login?next=%2Ftransactions%3Ffrom%3D%26to%3D");
    expect((await get("/")).headers.get("location")).toBe("http://localhost/login");
  });

  it("laisse passer le manifeste d'application (téléchargé sans cookie pour l'installation)", async () => {
    expect((await get("/manifest.webmanifest")).headers.get("x-middleware-next")).toBe("1");
  });

  it("répond 401 aux appels d'API sans session, sauf connexion / déconnexion", async () => {
    expect((await get("/api/transactions/export")).status).toBe(401);
    expect((await get("/api/auth/login")).headers.get("x-middleware-next")).toBe("1");
  });

  it("laisse passer une session signée, refuse une signature invalide", async () => {
    const token = await signSession({ uid: 1, username: "cliente", role: "USER", v: 0 });
    expect((await get("/categories", token)).headers.get("x-middleware-next")).toBe("1");
    expect((await get("/categories", `${token.slice(0, -2)}xx`)).status).toBe(307);
  });
});
