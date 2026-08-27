"use client";

import { useState, type ReactNode } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import type { ActionResult } from "@/lib/actions/types";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Body copy / description. */
  children?: ReactNode;
  /** Confirm button label. @default "Confirmar" */
  confirmLabel?: string;
  /** Cancel button label. @default "Cancelar" */
  cancelLabel?: string;
  /** Use the danger styling for destructive confirmations. @default false */
  danger?: boolean;
  /** Called on confirm; may return an ActionResult so this dialog can surface failures. */
  onConfirm: () => Promise<ActionResult<unknown>> | Promise<void> | void;
}

/**
 * Reusable confirmation modal for destructive/irreversible actions (delete, archive, skip
 * category rule). Runs the async confirm handler, shows a loading state, and renders any
 * returned error inline instead of failing silently (requirement 9.2).
 */
export function ConfirmDialog({
  open,
  onClose,
  title,
  children,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  danger = false,
  onConfirm,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setPending(true);
    setError(null);
    try {
      const result = await onConfirm();
      if (result && typeof result === "object" && "ok" in result && !result.ok) {
        setError(result.error);
        return;
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Se produjo un error inesperado");
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={pending ? () => undefined : onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={handleConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {error && (
        <Text color="danger" variant="caption" className="mt-md block">
          {error}
        </Text>
      )}
    </Modal>
  );
}
