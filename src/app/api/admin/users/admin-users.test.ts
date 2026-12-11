import { beforeEach, describe, expect, it } from "vitest";
import type { User } from "@/db/schema";
import { resetDb } from "@/test/db";
import { call, createUser, resetRequest, tokenFor } from "@/test/request";
import { POST as disable } from "./[id]/disable/route";
import { POST as enable } from "./[id]/enable/route";
import { POST as forcePasswordChange } from "./[id]/force-password-change/route";
import { POST as resetPassword } from "./[id]/reset-password/route";
import { GET as getOne, PATCH } from "./[id]/route";
import { GET as list, POST as create } from "./route";
import { GET as me } from "../../auth/me/route";
import { GET as exportCategories } from "../../categories/export/route";

describe("API d'administration des utilisateurs", () => {
  let admin: User;
  let adminToken: string;
  let user: User;
  let userToken: string;
  const asAdmin = (handler: Parameters<typeof call>[0], opts: Parameters<typeof call>[1] = {}) =>
    call(handler, { token: adminToken, ...opts });
  const onUser = (id: number | string) => ({ params: { id: String(id) } });

  beforeEach(async () => {
    await resetDb();
    resetRequest();
    admin = await createUser("admin", { role: "ADMIN" });
    user = await createUser("cliente");
    adminToken = await tokenFor(admin);
    userToken = await tokenFor(user);
  });

  it("réservée au rôle ADMIN", async () => {
    expect(await call(list)).toMatchObject({ status: 401 });
    expect(await call(list, { token: userToken })).toMatchObject({ status: 403 });
    const res = await asAdmin(list);
    expect(res.status).toBe(200);
    expect(res.json.users.map((u: User) => u.username)).toEqual(["admin", "cliente"]);
  });

  it("crée un compte, refuse les doublons et les données invalides", async () => {
    const body = { username: "houda", password: "Houda1234", mustChangePassword: true };
    const res = await asAdmin(create, { method: "POST", body });
    expect(res).toMatchObject({
      status: 201,
      json: { user: { username: "houda", role: "USER", mustChangePassword: true } },
    });
    expect(await asAdmin(create, { method: "POST", body })).toMatchObject({ status: 409 });
    expect(await asAdmin(create, { method: "POST", body: { username: "a b", password: "Houda1234" } })).toMatchObject({
      status: 400,
    });
    expect(await asAdmin(create, { method: "POST", body: { username: "zoe", password: "court" } })).toMatchObject({
      status: 400,
    });
  });

  it("PATCH : champs inconnus refusés, utilisateur inexistant → 404", async () => {
    expect(await asAdmin(PATCH, { method: "PATCH", body: { admin: true }, ...onUser(user.id) })).toMatchObject({
      status: 400,
      json: { error: "Champ(s) non autorisé(s) : admin" },
    });
    expect(await asAdmin(PATCH, { method: "PATCH", body: { role: "ADMIN" }, ...onUser(9999) })).toMatchObject({
      status: 404,
    });
    expect(await asAdmin(getOne, onUser("abc"))).toMatchObject({ status: 404 });
    expect(await asAdmin(getOne, onUser(user.id))).toMatchObject({
      status: 200,
      json: { user: { username: "cliente" } },
    });
  });

  it("désactiver coupe immédiatement l'accès ; réactiver le rend (avec une nouvelle connexion)", async () => {
    expect(await asAdmin(disable, { method: "POST", ...onUser(user.id) })).toMatchObject({ status: 200 });
    expect(await call(me, { token: userToken })).toMatchObject({ status: 401 });
    expect(await asAdmin(enable, { method: "POST", ...onUser(user.id) })).toMatchObject({
      status: 200,
      json: { user: { isActive: true } },
    });
  });

  it("changement de mot de passe exigé : /me reste accessible, le reste de l'API répond 403", async () => {
    await asAdmin(forcePasswordChange, { method: "POST", ...onUser(user.id) });
    expect(await call(me, { token: userToken })).toMatchObject({ status: 200 });
    expect(await call(exportCategories, { token: userToken })).toMatchObject({
      status: 403,
      json: { details: { code: "PASSWORD_CHANGE_REQUIRED" } },
    });
  });

  it("réinitialisation du mot de passe : valide, exige un changement par défaut, coupe les sessions", async () => {
    const reset = (body: unknown) => asAdmin(resetPassword, { method: "POST", body, ...onUser(user.id) });
    expect(await reset({ password: "court" })).toMatchObject({ status: 400 });
    expect(await reset("{pas du json")).toMatchObject({ status: 400 });
    expect(await reset({ password: "Nouveau123" })).toMatchObject({
      status: 200,
      json: { user: { mustChangePassword: true } },
    });
    expect(await call(me, { token: userToken })).toMatchObject({ status: 401 });
  });

  it("un administrateur ne peut pas se désactiver lui-même", async () => {
    expect(await asAdmin(disable, { method: "POST", ...onUser(admin.id) })).toMatchObject({ status: 400 });
  });
});
