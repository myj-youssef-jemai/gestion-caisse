import { ArrowLeft, KeyRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { PASSWORD_RULE } from "@/lib/password";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Mot de passe" };
export const dynamic = "force-dynamic";

export default async function PasswordPage() {
  const user = await requireUser({ allowMustChange: true });
  const forced = user.mustChangePassword;

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        {!forced && (
          <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink">
            <ArrowLeft size={15} /> Retour
          </Link>
        )}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-surface-2 text-ink-2">
            <KeyRound size={20} />
          </div>
          <h1 className="text-lg font-semibold text-ink">Modifier le mot de passe</h1>
          <p className="mt-1 text-sm text-ink-3">Compte « {user.username} »</p>
        </div>
        {forced && (
          <p className="mb-4 rounded-xl bg-warning-bg px-4 py-3 text-sm text-warning-ink">
            Pour continuer, vous devez choisir un nouveau mot de passe.
          </p>
        )}
        <PasswordForm rule={PASSWORD_RULE} forced={forced} />
      </div>
    </main>
  );
}
