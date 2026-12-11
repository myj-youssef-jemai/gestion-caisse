"use client";

import type { SyntheticEvent } from "react";

/** Lecteur d'un chapitre : lancer une vidéo met les autres en pause. */
export function GuideVideo({ src, poster, title }: { src: string; poster: string; title: string }) {
  const pauseOthers = (e: SyntheticEvent<HTMLVideoElement>) => {
    for (const v of document.querySelectorAll("video")) if (v !== e.currentTarget) v.pause();
  };

  return (
    <video
      className="aspect-video w-full rounded-xl bg-black"
      controls
      preload="none"
      playsInline
      poster={poster}
      onPlay={pauseOthers}
      aria-label={`Vidéo : ${title}`}
    >
      <source src={src} type="video/mp4" />
      Votre navigateur ne peut pas lire cette vidéo.
    </video>
  );
}
