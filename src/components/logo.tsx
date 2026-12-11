import Image from "next/image";

/** Logo de l'application (généré depuis build/logo-source.png par scripts/generate-icons.mjs). */
export function Logo({ large = false }: { large?: boolean }) {
  const size = large ? 72 : 36;
  // PNG déjà dimensionné : servi tel quel, sans passer par l'optimiseur d'images.
  return <Image src="/logo.png" alt="" width={size} height={size} priority unoptimized className="shrink-0" />;
}
