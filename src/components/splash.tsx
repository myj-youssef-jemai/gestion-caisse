"use client";

import { useEffect, useState } from "react";
import { Logo } from "./logo";

/** Durée minimale d'affichage, pour éviter un simple clignotement quand tout est déjà en cache. */
const MIN_MS = 700;
/** Avec un message de bienvenue, on laisse le temps de le lire. */
const MIN_MS_WELCOME = 1300;

/**
 * Écran de démarrage : rendu dans le HTML initial (donc visible tout de suite),
 * il s'efface quand l'application est prête (hydratée). Il n'apparaît qu'à l'ouverture
 * du site (et juste après la connexion) : le layout racine n'est pas re-rendu lors des
 * changements de page. Si une session est ouverte, il souhaite la bienvenue à l'utilisateur.
 */
export function Splash({ name }: { name?: string }) {
  const [done, setDone] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const min = name ? MIN_MS_WELCOME : MIN_MS;
    const hide = setTimeout(() => setDone(true), Math.max(0, min - performance.now()));
    return () => clearTimeout(hide);
  }, [name]);

  useEffect(() => {
    if (!done) return;
    const remove = setTimeout(() => setGone(true), 400);
    return () => clearTimeout(remove);
  }, [done]);

  if (gone) return null;
  return (
    <div className="splash" data-done={done ? "" : undefined} role="status" aria-label="Chargement de l'application">
      <div className="flex flex-col items-center gap-5 px-6 text-center">
        <div className="splash-logo">
          <Logo large />
        </div>
        {name ? (
          <div className="splash-text">
            <p className="text-xl font-semibold tracking-tight text-ink">Bienvenue, {name}</p>
            <p className="mt-1 text-sm text-ink-3">Gestion des dépenses</p>
          </div>
        ) : (
          <p className="text-base font-semibold tracking-tight text-ink">Dépenses</p>
        )}
        <div className="splash-bar h-1 w-32 rounded-full" />
      </div>
    </div>
  );
}
