import { beforeEach, describe, expect, it } from "vitest";
import { SESSION_COOKIE } from "@/lib/session-token";
import { resetDb } from "@/test/db";
import { call, createUser, PASSWORD, request, resetRequest } from "@/test/request";
import { POST as changePassword } from "./change-password/route";
import { POST as login } from "./login/route";
import { POST as logout } from "./logout/route";
import { GET as me } from "./me/route";

const tryLogin = (username: string, password: string) =>
  call(login, { method: "POST", path: "/api/auth/login", body: { username, password } });

describe("API d'authentification", () => {
  beforeEach(async () => {
    await resetDb();
    resetRequest();
  });

  it("connexion : jeton Bearer + cookie de session, puis /me", async () => {
    await createUser("cliente");
    const res = await tryLogin("  cliente ", PASSWORD);
    expect(res.status).toBe(200);
    expect(res.json).toMatchObject({ tokenType: "Bearer", expiresIn: 604800, user: { username: "cliente" } });
    expect(res.json.user.passwordHash).toBeUndefined();
    expect(request.cookies.get(SESSION_COOKIE)).toBe(res.json.token);

    resetRequest();
    const who = await call(me, { token: res.json.token });
    expect(who).toMatchObject({ status: 200, json: { user: { username: "cliente", role: "USER" } } });
  });

  it("refus : mauvais mot de passe, identifiant inconnu, corps invalide, compte désactivé", async () => {
    await createUser("cliente");
    await createUser("partie", { isActive: false });
    expect(await tryLogin("cliente", "mauvais")).toMatchObject({ status: 401 });
    expect(await tryLogin("inconnue", PASSWORD)).toMatchObject({ status: 401 });
    expect(await tryLogin("", "")).toMatchObject({ status: 400 });
    expect(await call(login, { method: "POST", body: "pas du json" })).toMatchObject({ status: 400 });
    expect(await tryLogin("partie", PASSWORD)).toMatchObject({ status: 403 });
  });

  it("l'identifiant ne tient pas compte des majuscules (claviers de téléphone)", async () => {
    await createUser("Houda");
    expect(await tryLogin("houda", PASSWORD)).toMatchObject({ status: 200, json: { user: { username: "Houda" } } });
    expect(await tryLogin("HOUDA", PASSWORD)).toMatchObject({ status: 200 });
  });

  it("si deux anciens comptes ne diffèrent que par la casse, l'identifiant exact est prioritaire", async () => {
    await createUser("sami");
    await createUser("Sami", { passwordHash: "inutilisable" });
    expect(await tryLogin("sami", PASSWORD)).toMatchObject({ status: 200, json: { user: { username: "sami" } } });
    // Ambigu : ni l'un ni l'autre n'est choisi au hasard.
    expect(await tryLogin("SAMI", PASSWORD)).toMatchObject({ status: 401 });
  });

  it("bloque l'adresse IP après 8 échecs, même avec le bon mot de passe", async () => {
    await createUser("cliente");
    for (let i = 0; i < 8; i++) expect((await tryLogin("cliente", "mauvais")).status).toBe(401);
    expect(await tryLogin("cliente", PASSWORD)).toMatchObject({
      status: 429,
      json: { error: "Trop de tentatives. Réessayez dans quelques minutes." },
    });
  });

  it("/me sans session → 401 ; avec un jeton falsifié → 401", async () => {
    expect(await call(me)).toMatchObject({ status: 401 });
    expect(await call(me, { token: "abc.def.ghi" })).toMatchObject({ status: 401 });
  });

  it("changer son mot de passe coupe les autres sessions et renvoie un nouveau jeton", async () => {
    await createUser("cliente");
    const { json } = await tryLogin("cliente", PASSWORD);
    const old = json.token;
    const body = (currentPassword: string, newPassword: string) => ({ currentPassword, newPassword });

    expect(await call(changePassword, { method: "POST", token: old, body: body("faux", "Nouveau123") })).toMatchObject({
      status: 400,
      json: { error: "Mot de passe actuel incorrect." },
    });
    expect(await call(changePassword, { method: "POST", token: old, body: body(PASSWORD, "court") })).toMatchObject({
      status: 400,
    });
    const ok = await call(changePassword, { method: "POST", token: old, body: body(PASSWORD, "Nouveau123") });
    expect(ok.status).toBe(200);

    expect(await call(me, { token: old })).toMatchObject({ status: 401 });
    expect(await call(me, { token: ok.json.token })).toMatchObject({ status: 200 });
    expect(await tryLogin("cliente", "Nouveau123")).toMatchObject({ status: 200 });
  });

  it("déconnexion : supprime le cookie", async () => {
    await createUser("cliente");
    await tryLogin("cliente", PASSWORD);
    expect(request.cookies.has(SESSION_COOKIE)).toBe(true);
    expect(await call(logout, { method: "POST" })).toMatchObject({ status: 200 });
    expect(request.cookies.has(SESSION_COOKIE)).toBe(false);
  });
});
