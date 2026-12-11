"use client";

import { useState, useTransition } from "react";
import { AmountField, isAmountInvalid } from "@/components/amount-field";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Field, Input } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { useToast } from "@/components/ui/toast";
import { today } from "@/lib/dates";
import { millisToInput } from "@/lib/format";
import type { TxRow } from "@/lib/queries";
import { saveTransaction } from "./actions";

export type CategoryOption = { id: number; name: string; color: string; isActive: boolean };

/** Ajout ou modification d'une transaction (dans la fenêtre de la page Transactions). */
export function TransactionForm({
  editing,
  categories,
  onClose,
}: {
  editing: TxRow | null;
  categories: CategoryOption[];
  onClose: () => void;
}) {
  const [categoryId, setCategoryId] = useState(editing ? String(editing.categoryId) : "");
  const [date, setDate] = useState(editing?.date ?? today());
  const [amount, setAmount] = useState(editing ? millisToInput(editing.amountMillis) : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  // Seules les catégories actives sont proposées (+ la catégorie actuelle si on modifie).
  const options = categories
    .filter((c) => c.isActive || (editing && c.id === editing.categoryId))
    .map((c) => ({ value: String(c.id), label: c.name, color: c.color, hint: c.isActive ? undefined : "inactive" }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId) return setError("Choisissez une catégorie.");
    startTransition(async () => {
      const res = await saveTransaction({ id: editing?.id, categoryId: Number(categoryId), date, amount });
      if (res.ok) {
        toast(res.message ?? "Enregistré.");
        onClose();
      } else setError(res.error);
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Catégorie">
        <Combobox
          options={options}
          value={categoryId}
          onChange={(v) => {
            setCategoryId(v);
            setError(null);
          }}
          placeholder="Rechercher une catégorie…"
          emptyText="Aucune catégorie active ne correspond"
        />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <AmountField value={amount} onChange={setAmount} example="125,500" />
      </div>
      {options.length === 0 && (
        <p className="rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning-ink">
          Aucune catégorie active : créez-en une dans la page Catégories.
        </p>
      )}
      <FormError>{error}</FormError>
      <div className="flex justify-end gap-2 pt-1">
        <Button onClick={onClose}>Annuler</Button>
        <Button type="submit" variant="primary" disabled={pending || isAmountInvalid(amount)}>
          {pending ? "Enregistrement…" : editing ? "Enregistrer" : "Ajouter"}
        </Button>
      </div>
    </form>
  );
}
