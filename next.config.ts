import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Toutes les pages lisent des données vivantes (caisse) : rendu dynamique classique.
  serverExternalPackages: ["@libsql/client", "libsql", "exceljs"],
  experimental: {
    // Import Excel/CSV : fichiers jusqu'à ~5 Mo
    serverActions: { bodySizeLimit: "6mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
