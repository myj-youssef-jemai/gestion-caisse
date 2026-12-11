"use client";

import { useEffect, useState } from "react";

/** Lit des variables CSS (couleurs du thème) et se met à jour au changement de thème. */
export function useCssVars<T extends string>(names: readonly T[]): Record<T, string> | null {
  const [values, setValues] = useState<Record<T, string> | null>(null);
  const key = names.join(",");

  useEffect(() => {
    const read = () => {
      const s = getComputedStyle(document.documentElement);
      const out = {} as Record<T, string>;
      for (const n of key.split(",") as T[]) out[n] = s.getPropertyValue(`--${n}`).trim();
      setValues(out);
    };
    read();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", read);
    window.addEventListener("themechange", read);
    return () => {
      mq.removeEventListener("change", read);
      window.removeEventListener("themechange", read);
    };
  }, [key]);

  return values;
}
