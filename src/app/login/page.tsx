import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  if (await getCurrentUser()) redirect("/");
  const sp = await searchParams;
  // Destination interne uniquement (pas de « //site » ni de « /\site », lus comme une autre adresse).
  const next = typeof sp.next === "string" && /^\/(?![/\\])/.test(sp.next) ? sp.next : "/";
  return (
    <AuthShell subtitle="Connectez-vous pour continuer">
      <LoginForm next={next} />
    </AuthShell>
  );
}
