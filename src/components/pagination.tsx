"use client";

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, parsePageSize } from "@/lib/paging";
import { useUrlUpdate } from "@/lib/use-url-update";
import { cn } from "@/lib/utils";

type BarProps = {
  page: number;
  pageCount: number;
  size: number;
  total: number;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
  pending?: boolean;
  children?: React.ReactNode;
};

/** Barre de pagination (état géré par l'appelant). `children` : texte de gauche (ex. nombre de lignes). */
export function PagerBar({ page, pageCount, size, total, onPage, onSize, pending, children }: BarProps) {
  if (total === 0) return null;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line px-4 py-3 text-sm text-ink-3 transition-opacity sm:px-5",
        pending && "opacity-60",
      )}
    >
      <div className="w-full sm:w-auto">{children}</div>
      <div className="flex w-full items-center justify-between gap-2 min-[360px]:gap-3 sm:w-auto sm:justify-end sm:gap-5">
        {total > PAGE_SIZES[0] && (
          <label className="flex shrink-0 items-center gap-2 text-[13px] whitespace-nowrap">
            <span className="hidden sm:inline">Lignes par page</span>
            <Select
              value={size}
              onChange={(e) => onSize(Number(e.target.value))}
              aria-label="Lignes par page"
              className="h-8 w-auto min-w-16 py-0 text-[13px]"
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
        )}
        {pageCount > 1 && (
          // Sous 360 px, seules les flèches précédente / suivante restent (place insuffisante pour « et »).
          <div className="flex items-center gap-1 sm:gap-1.5">
            <Button
              size="icon"
              className="max-[359px]:hidden"
              aria-label="Première page"
              title="Première page"
              disabled={page <= 1}
              onClick={() => onPage(1)}
            >
              <ChevronsLeft size={16} />
            </Button>
            <Button
              size="icon"
              aria-label="Page précédente"
              title="Page précédente"
              disabled={page <= 1}
              onClick={() => onPage(page - 1)}
            >
              <ChevronLeft size={16} />
            </Button>
            <span className="tabular px-1.5 whitespace-nowrap text-ink-2">
              {page} / {pageCount}
            </span>
            <Button
              size="icon"
              aria-label="Page suivante"
              title="Page suivante"
              disabled={page >= pageCount}
              onClick={() => onPage(page + 1)}
            >
              <ChevronRight size={16} />
            </Button>
            <Button
              size="icon"
              className="max-[359px]:hidden"
              aria-label="Dernière page"
              title="Dernière page"
              disabled={page >= pageCount}
              onClick={() => onPage(pageCount)}
            >
              <ChevronsRight size={16} />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Pagination pilotée par l'URL (`page` et `size`), pour les listes chargées côté serveur. */
export function Pagination({
  page,
  pageCount,
  total,
  children,
}: {
  page: number;
  pageCount: number;
  total: number;
  children?: React.ReactNode;
}) {
  const { params, navigate, pending, searchParams: sp } = useUrlUpdate();

  const go = (patch: Record<string, string | null>) => {
    const p = params();
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    navigate(p, { push: true });
  };

  return (
    <PagerBar
      page={page}
      pageCount={pageCount}
      size={parsePageSize(sp.get("size"))}
      total={total}
      pending={pending}
      onPage={(n) => go({ page: n > 1 ? String(n) : null })}
      onSize={(n) => go({ size: n === DEFAULT_PAGE_SIZE ? null : String(n), page: null })}
    >
      {children}
    </PagerBar>
  );
}
