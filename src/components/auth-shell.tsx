import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { MadeByMeyji } from "@/components/meyji";

/** Mise en page des écrans hors application : connexion, création du compte au premier lancement. */
export function AuthShell({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="my-auto w-full max-w-sm py-10">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-3">
            <Logo large />
          </div>
          <h1 className="text-lg font-semibold text-ink">Gestion des dépenses</h1>
          <p className="mt-1 text-sm text-ink-3">{subtitle}</p>
        </div>
        {children}
      </div>
      <footer>
        <MadeByMeyji />
      </footer>
    </main>
  );
}
