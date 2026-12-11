"use client";

import type { ReactNode } from "react";
import { Button } from "./button";
import { Dialog } from "./dialog";

/** Demande de confirmation d'une action définitive (suppression). */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  pending,
  confirmLabel = "Supprimer",
  pendingLabel = "Suppression…",
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: ReactNode;
  pending?: boolean;
  confirmLabel?: string;
  pendingLabel?: string;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={title}
      description={description}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="danger" onClick={onConfirm} disabled={pending}>
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </>
      }
    />
  );
}
