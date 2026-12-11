"use server";

import { redirect } from "next/navigation";
import { clearSession } from "@/lib/auth";

// La connexion passe par l'API /api/auth/login (voir login-form.tsx).

export async function logout() {
  await clearSession();
  redirect("/login");
}
