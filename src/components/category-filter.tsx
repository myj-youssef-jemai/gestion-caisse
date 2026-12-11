"use client";

import { Combobox, type ComboOption } from "@/components/ui/combobox";
import { useUrlUpdate } from "@/lib/use-url-update";
import { cn } from "@/lib/utils";

/** Filtre catégorie synchronisé avec l'URL (conserve la période). */
export function CategoryFilter({ options }: { options: ComboOption[] }) {
  const { params, navigate, pending, searchParams: sp } = useUrlUpdate();

  return (
    <Combobox
      className={cn("w-full transition-opacity sm:w-52", pending && "opacity-60")}
      options={options}
      value={sp.get("category") ?? ""}
      onChange={(v) => {
        const p = params();
        if (v) p.set("category", v);
        else p.delete("category");
        navigate(p);
      }}
      allowClear
      clearLabel="Toutes les catégories"
      placeholder="Rechercher une catégorie…"
    />
  );
}
