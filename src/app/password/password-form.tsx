"use client";

import { useActionState } from "react";
import { logout } from "@/app/login/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { changePassword, type PasswordState } from "./actions";

export function PasswordForm({ rule, forced }: { rule: string; forced: boolean }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePassword, undefined);

  return (
    <div className="flex flex-col gap-3">
      <form
        action={action}
        key={state?.success ? "done" : "form"}
        className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6 shadow-soft"
      >
        <Field label="Mot de passe actuel" error={state?.field === "current" ? state.error : undefined}>
          <Input name="current" type="password" autoComplete="current-password" required autoFocus />
        </Field>
        <Field label="Nouveau mot de passe" hint={rule} error={state?.field === "next" ? state.error : undefined}>
          <Input name="next" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Confirmer le nouveau mot de passe" error={state?.field === "confirm" ? state.error : undefined}>
          <Input name="confirm" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <FormError>{!state?.field && state?.error}</FormError>
        {state?.success && (
          <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-positive" role="status">
            Mot de passe modifié. Vos autres sessions ont été déconnectées.
          </p>
        )}
        <Button type="submit" variant="primary" disabled={pending} className="mt-1 w-full">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </form>
      {forced && (
        <form action={logout} className="text-center">
          <button type="submit" className="text-sm text-ink-3 hover:text-ink">
            Se déconnecter
          </button>
        </form>
      )}
    </div>
  );
}
