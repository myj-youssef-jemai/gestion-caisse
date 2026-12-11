"use client";

import { Field, Input } from "@/components/ui/field";
import { formatMoney, parseAmountInput } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Le montant saisi est-il refusé ? (un champ vide n'est pas une erreur : il est simplement requis) */
export const isAmountInvalid = (value: string) => value !== "" && !parseAmountInput(value).ok;

/** Montant TTC (3 décimales) : contrôle à la frappe et aperçu du montant reconnu. */
export function AmountField({
  value,
  onChange,
  example,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Exemple affiché tant que rien n'est saisi (ex. « 125,500 »). */
  example: string;
}) {
  const check = value ? parseAmountInput(value) : null;
  return (
    <Field
      label="Montant TTC"
      error={check && !check.ok ? check.error : undefined}
      hint={check?.ok ? formatMoney(check.millis) : `3 décimales maximum, ex. ${example}`}
    >
      <Input
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0,000"
        required
        className={cn("tabular", check && !check.ok && "border-negative")}
      />
    </Field>
  );
}
