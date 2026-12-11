import type { ReactNode } from "react";

/** Message d'erreur d'un formulaire ; rien n'est affiché s'il est vide. */
export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-negative">
      {children}
    </p>
  );
}
