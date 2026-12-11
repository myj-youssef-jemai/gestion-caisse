"use server";

import { redirect } from "next/navigation";
import { changeOwnPassword, requireUser } from "@/lib/auth";

export type PasswordState = { error?: string; field?: "current" | "next" | "confirm"; success?: boolean } | undefined;

export async function changePassword(_: PasswordState, formData: FormData): Promise<PasswordState> {
  const user = await requireUser({ allowMustChange: true });
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (next !== confirm) return { error: "Les deux mots de passe ne correspondent pas.", field: "confirm" };

  const res = await changeOwnPassword(user.id, current, next);
  if (!res.ok) return { error: res.error, field: res.field };
  if (user.mustChangePassword) redirect("/");
  return { success: true };
}
