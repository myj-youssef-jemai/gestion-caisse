import type { MetadataRoute } from "next";

/** Installation sur l'écran d'accueil (téléphone) ou comme application (Chrome, Edge) : icône, plein écran. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Gestion des dépenses",
    short_name: "Dépenses",
    description: "Gestion des dépenses et revenus",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#121211",
    theme_color: "#121211",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
