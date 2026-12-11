"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";

/**
 * Connexion via l'API, puis chargement complet de la page de destination : l'écran de démarrage
 * s'affiche alors avec « Bienvenue, … ». (Avec une Server Action, Next rafraîchit la page de
 * connexion dès que le cookie est posé et l'on part par une navigation interne, sans écran d'accueil.)
 */
export function LoginForm({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const password = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: fd.get("username"), password: fd.get("password") }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        window.location.replace(data.user?.mustChangePassword ? "/password" : next);
        return; // on garde le bouton « Connexion… » jusqu'au chargement de la page
      }
      setError(data.error ?? "Connexion impossible.");
    } catch {
      setError("Connexion impossible. Vérifiez votre connexion internet.");
    }
    // L'identifiant est conservé : seul le mot de passe est à retaper.
    if (password.current) {
      password.current.value = "";
      password.current.focus();
    }
    setPending(false);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6 shadow-soft">
      <Field label="Identifiant">
        {/* Pas de majuscule ni de correction automatiques du clavier (téléphones). */}
        <Input
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          autoFocus
        />
      </Field>
      <Field label="Mot de passe">
        <Input ref={password} name="password" type="password" autoComplete="current-password" required />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" variant="primary" disabled={pending} className="mt-1 w-full">
        {pending ? "Connexion…" : "Se connecter"}
      </Button>
    </form>
  );
}
