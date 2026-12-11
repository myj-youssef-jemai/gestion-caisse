"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { Field, Input } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { normalizeHex, PRESET_COLORS } from "@/lib/colors";
import { CATEGORY_NAME_MAX } from "@/lib/limits";
import type { CategoryWithStats } from "@/lib/queries";
import { saveCategory } from "./actions";

/** Création ou modification d'une catégorie (dans la fenêtre de la page Catégories). */
export function CategoryForm({ editing, onClose }: { editing: CategoryWithStats | null; onClose: () => void }) {
  const [name, setName] = useState(editing?.name ?? "");
  const [color, setColor] = useState(editing?.color ?? PRESET_COLORS[0]);
  const [hexInput, setHexInput] = useState(editing?.color ?? PRESET_COLORS[0]);
  const [isActive, setIsActive] = useState(editing?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const applyColor = (c: string) => {
    setColor(c);
    setHexInput(c);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const hex = normalizeHex(hexInput);
    if (!hex) return setError("Couleur hexadécimale invalide (ex. #2a78d6).");
    startTransition(async () => {
      const res = await saveCategory({ id: editing?.id, name, color: hex, isActive });
      if (res.ok) {
        toast(res.message ?? "Enregistré.");
        onClose();
      } else setError(res.error);
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Nom">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex. Matières premières"
          required
          autoFocus
          maxLength={CATEGORY_NAME_MAX}
        />
      </Field>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-medium text-ink-2">Couleur</span>
        <ColorPicker value={color} onChange={applyColor} />
        <Input
          value={hexInput}
          onChange={(e) => {
            setHexInput(e.target.value);
            const hex = normalizeHex(e.target.value);
            if (hex) setColor(hex);
          }}
          className="w-32 font-mono"
          placeholder="#2a78d6"
          aria-label="Code hexadécimal"
          maxLength={7}
        />
      </div>

      <div className="flex items-center justify-between rounded-xl border border-line px-4 py-3">
        <div>
          <p className="text-sm font-medium text-ink">Catégorie active</p>
          <p className="text-xs text-ink-3">Inactive : n&apos;est plus proposée pour les nouvelles transactions.</p>
        </div>
        <Switch checked={isActive} onChange={setIsActive} label="Catégorie active" />
      </div>

      <FormError>{error}</FormError>
      <div className="flex justify-end gap-2 pt-1">
        <Button onClick={onClose}>Annuler</Button>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Enregistrement…" : editing ? "Enregistrer" : "Créer"}
        </Button>
      </div>
    </form>
  );
}
