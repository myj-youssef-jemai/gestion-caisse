import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

/**
 * Filtres stockés dans l'adresse (?from=…&category=…).
 *
 * Changer un filtre lance une navigation qui prend un instant : pendant ce temps, `useSearchParams` renvoie
 * encore l'ancienne adresse. Sans précaution, deux actions rapides (« Tout » puis une catégorie) s'annulent :
 * la seconde repart de l'adresse d'avant la première. On retient donc la dernière adresse demandée.
 */
export function useUrlUpdate() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const requested = useRef<string | null>(null);
  const current = searchParams.toString();

  useEffect(() => {
    if (requested.current === current) requested.current = null;
  }, [current]);

  return {
    pending,
    searchParams,
    /** Paramètres à jour, y compris une navigation demandée mais pas encore affichée. */
    params: () => new URLSearchParams(requested.current ?? current),
    navigate(params: URLSearchParams, { push = false } = {}) {
      requested.current = params.toString();
      const url = `${pathname}?${params.toString()}`;
      startTransition(() => (push ? router.push(url, { scroll: false }) : router.replace(url, { scroll: false })));
    },
  };
}
