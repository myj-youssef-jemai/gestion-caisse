import Image from "next/image";
import { cn } from "@/lib/utils";

/** Réalisation du projet : Meyji Solutions. */
const RATIO = 532 / 144;

/** Logo Meyji Solutions ; une variante au gris éclairci est affichée en thème sombre. */
export function MeyjiLogo({ height = 20, className }: { height?: number; className?: string }) {
  const width = Math.round(height * RATIO);
  return (
    <span className={cn("inline-flex shrink-0", className)}>
      {/* PNG déjà dimensionné (et léger) : servi tel quel, sans passer par l'optimiseur d'images. */}
      <Image
        src="/meyji/logo.png"
        alt="Meyji Solutions"
        width={width}
        height={height}
        unoptimized
        className="dark-hidden"
      />
      <Image
        src="/meyji/logo-dark.png"
        alt="Meyji Solutions"
        width={width}
        height={height}
        unoptimized
        className="light-hidden"
      />
    </span>
  );
}

/** Mention discrète « Réalisé par Meyji Solutions ». */
export function MadeByMeyji({ className }: { className?: string }) {
  return (
    // Alignement sur la ligne de base : le bas de l'image correspond au pied des lettres « MEYJI »
    // (les traits lumineux au-dessus rendent un centrage vertical trompeur).
    <div className={cn("flex items-baseline justify-center gap-2 text-xs text-ink-3", className)}>
      <span>Réalisé par</span>
      <MeyjiLogo height={24} />
    </div>
  );
}
