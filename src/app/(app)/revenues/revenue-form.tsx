"use client";

import { useState, useTransition } from "react";
import { AmountField, isAmountInvalid } from "@/components/amount-field";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { useToast } from "@/components/ui/toast";
import type { Revenue } from "@/db/schema";
import { today } from "@/lib/dates";
import { millisToInput } from "@/lib/format";
import { NOTE_MAX } from "@/lib/limits";
import { saveRevenue } from "./actions";

/** Ajout ou modification d'un revenu (dans la fenêtre de la page Revenus). */
export function RevenueForm({ editing, onClose }: { editing: Revenue | null; onClose: () => void }) {
  const [date, setDate] = useState(editing?.date ?? today());
  const [amount, setAmount] = useState(editing ? millisToInput(editing.amountMillis) : "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveRevenue({ id: editing?.id, date, amount, note });
      if (res.ok) {
        toast(res.message ?? "Enregistré.");
        onClose();
      } else setError(res.error);
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required autoFocus />
        </Field>
        <AmountField value={amount} onChange={setAmount} example="1 250,000" />
      </div>
      <Field label="Note (facultatif)" hint={`${note.length}/${NOTE_MAX}`}>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          maxLength={NOTE_MAX}
          placeholder="Ex. Vente comptoir, facture n°…"
        />
      </Field>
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
