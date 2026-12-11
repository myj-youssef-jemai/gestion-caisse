import { Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

/** Un peu plus petits sous 360 px de large, pour laisser la place au contenu de la ligne. */
const compact = "max-[359px]:h-7 max-[359px]:w-7";

/** Boutons Modifier / Supprimer d'une ligne de liste. */
export function RowActions({
  onEdit,
  onDelete,
  className,
}: {
  onEdit: () => void;
  onDelete: () => void;
  className?: string;
}) {
  return (
    <div className={cn("flex shrink-0 justify-end gap-0.5", className)}>
      <Button variant="ghost" size="icon" aria-label="Modifier" title="Modifier" onClick={onEdit} className={compact}>
        <Pencil size={15} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Supprimer"
        title="Supprimer"
        onClick={onDelete}
        className={compact}
      >
        <Trash2 size={15} />
      </Button>
    </div>
  );
}
