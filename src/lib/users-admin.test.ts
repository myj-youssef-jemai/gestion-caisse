import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { users } from "@/db/schema";
import { resetDb } from "@/test/db";
import type { CurrentUser } from "./auth";
import { createUser, createUserSchema, updateUser } from "./users-admin";

const make = async (username: string, role: "ADMIN" | "USER" = "USER") => {
  const res = await createUser(createUserSchema.parse({ username, password: "MotDePasse1", role }));
  if (!res.ok) throw new Error(res.error);
  return res.data;
};

describe("gestion des utilisateurs", () => {
  let admin: CurrentUser;
  beforeEach(async () => {
    await resetDb();
    admin = await make("admin", "ADMIN");
  });

  it("refuse un identifiant déjà utilisé", async () => {
    await make("cliente");
    const res = await createUser(createUserSchema.parse({ username: "cliente", password: "MotDePasse1" }));
    expect(res).toMatchObject({ ok: false, status: 409 });
    // Même identifiant à la casse près : refusé aussi, à la création comme au renommage.
    const upper = await createUser(createUserSchema.parse({ username: "Cliente", password: "MotDePasse1" }));
    expect(upper).toMatchObject({ ok: false, status: 409 });
    const other = await make("autre");
    expect(await updateUser(admin, other.id, { username: "CLIENTE" })).toMatchObject({ ok: false, status: 409 });
    expect(await updateUser(admin, other.id, { username: "Autre" })).toMatchObject({ ok: true });
  });

  it("un administrateur ne peut pas retirer ses propres droits", async () => {
    expect(await updateUser(admin, admin.id, { isActive: false })).toMatchObject({ ok: false, status: 400 });
    expect(await updateUser(admin, admin.id, { role: "USER" })).toMatchObject({ ok: false, status: 400 });
  });

  it("il reste toujours au moins un administrateur actif", async () => {
    const other = await make("second", "ADMIN");
    expect(await updateUser(admin, other.id, { isActive: false })).toMatchObject({ ok: true });
    const res = await updateUser(other, admin.id, { role: "USER" });
    expect(res).toMatchObject({ ok: false, error: "Il doit rester au moins un administrateur actif." });
  });

  it("deux administrateurs qui se retirent leurs droits au même moment : l'un des deux reste administrateur", async () => {
    const other = await make("second", "ADMIN");
    const results = await Promise.all([
      updateUser(admin, other.id, { role: "USER" }),
      updateUser(other, admin.id, { isActive: false }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({
      status: 400,
      error: "Il doit rester au moins un administrateur actif.",
    });
    const admins = await db.select().from(users).where(eq(users.role, "ADMIN"));
    expect(admins.filter((u) => u.isActive)).toHaveLength(1);
  });

  it("un nouveau mot de passe ou une désactivation coupent les sessions ouvertes", async () => {
    const user = await make("cliente");
    const version = async () =>
      (await db.select({ v: users.sessionVersion }).from(users).where(eq(users.id, user.id)))[0].v;
    const v0 = await version();
    await updateUser(admin, user.id, { mustChangePassword: true });
    expect(await version()).toBe(v0);
    await updateUser(admin, user.id, { password: "Nouveau123" });
    expect(await version()).toBe(v0 + 1);
    await updateUser(admin, user.id, { isActive: false });
    expect(await version()).toBe(v0 + 2);
  });
});
